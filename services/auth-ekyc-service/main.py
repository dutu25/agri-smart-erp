import logging
import os
import re
import cv2
import numpy as np
import jwt
import psycopg2
import hashlib
import base64
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import insightface
from rapidocr_onnxruntime import RapidOCR
from fastapi.middleware.cors import CORSMiddleware

# Initialize logging
logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Smart Farm eKYC & Auth Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
security = HTTPBearer()

DB_URL = os.getenv("DB_CONNECTION_STRING")
JWT_SECRET = os.getenv("JWT_SECRET", "super-secret-jwt-key-change-in-production-32bytes")
AES_KEY = os.getenv("LOCAL_DB_ENCRYPTION_KEY", os.urandom(32))
if isinstance(AES_KEY, str):
    AES_KEY = AES_KEY.encode()[:32].ljust(32, b'0')

aesgcm = AESGCM(AES_KEY)

# Initialize InsightFace and RapidOCR
ocr = RapidOCR()
face_app = insightface.app.FaceAnalysis(name="buffalo_s", providers=['CPUExecutionProvider'])
face_app.prepare(ctx_id=0, det_size=(640, 640))

def get_embedding_from_base64(b64_str: str):
    try:
        if ',' in b64_str:
            b64_str = b64_str.split(',')[1]
        img_data = base64.b64decode(b64_str)
        nparr = np.frombuffer(img_data, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            return None
        faces = face_app.get(img)
        if len(faces) == 0:
            return None
        return faces[0].embedding
    except Exception as e:
        logging.error(f"Error in get_embedding_from_base64: {str(e)}")
        return None

def get_db():
    if not DB_URL:
        raise HTTPException(status_code=500, detail="Database connection string not configured")
    return psycopg2.connect(DB_URL)

def cos_sim(a, b):
    a = np.array(a)
    b = np.array(b)
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

def encrypt_aes(plain_text: str) -> str:
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, plain_text.encode('utf-8'), None)
    # Using format compatible with the Go decryption: nonce.hex() + ciphertext.hex()
    # BUT current Go code expects hex string WITHOUT colon, while Python here adds a colon.
    # Actually, looking at Go's DecryptAES: 
    # data, err := hex.DecodeString(cipherHex)
    # So it expects standard hex string, not with colon.
    # Let's fix Python to match Go:
    return (nonce + ciphertext).hex()

def decrypt_aes(cipher_text: str) -> str:
    try:
        # Go code does: data, err := hex.DecodeString(cipherHex)
        # So we should parse it back as raw bytes.
        data = bytes.fromhex(cipher_text)
        nonce_size = 12 # aesgcm.NonceSize() is usually 12
        nonce, ciphertext = data[:nonce_size], data[nonce_size:]
        return aesgcm.decrypt(nonce, ciphertext, None).decode('utf-8')
    except Exception as e:
         raise HTTPException(status_code=500, detail=f"Decryption failed: {str(e)}")

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    cccd_number: str

@app.post("/api/ekyc/register", response_model=TokenResponse)
async def register_ekyc(
    name: str = Form(...), 
    phone: str = Form(...), 
    base_salary: str = Form(...),
    bank_info: str = Form(...),
    role_title: str = Form(...),
    chip_face_base64: str = Form(None),
    file: UploadFile = File(...)
):
    contents = await file.read()
    logging.info(f"Received image size for register: {len(contents)} with filename: {file.filename}")
    print(f"DEBUG: Read {len(contents)} bytes from file {file.filename}")
    print(f"DEBUG: Received image size for register: {len(contents)}")
    nparr = np.frombuffer(contents, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        raise HTTPException(status_code=400, detail="Could not decode image")

    h, w, _ = img.shape
    top_half = img[0:int(h*0.6), 0:w]
    bottom_half = img[int(h*0.4):h, 0:w]

    faces = face_app.get(top_half)
    if len(faces) == 0:
        raise HTTPException(status_code=400, detail="No face detected")
    face_embedding = faces[0].embedding.tolist()

    ocr_result, _ = ocr(bottom_half)
    full_text = " ".join([line[1] for line in ocr_result]) if ocr_result else ""
    cccd_match = re.search(r'\b\d{12}\b', full_text)
    if not cccd_match:
        raise HTTPException(status_code=400, detail="Could not extract 12-digit CCCD")
    cccd_number = cccd_match.group(0)

    # Save to DB
    print(f"DEBUG: Attempting to save to DB for {cccd_number}")
    conn = get_db()
    cur = conn.cursor()
    try:
        print(f"DEBUG: Inserting employee: {name}, {phone}, {cccd_number}")
        # Thêm role_title vào câu lệnh INSERT
        cur.execute("INSERT INTO local_employees (full_name_encrypted, phone_encrypted, id_card_encrypted, id_card_hash, bank_account_encrypted, base_salary_encrypted, face_embedding_encrypted, role_title, chip_face_base64_encrypted) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
                    (encrypt_aes(name), encrypt_aes(phone), encrypt_aes(cccd_number), hashlib.sha256(cccd_number.encode()).hexdigest(), encrypt_aes(bank_info), encrypt_aes(base_salary), encrypt_aes(",".join(map(str, face_embedding))), role_title, encrypt_aes(chip_face_base64) if chip_face_base64 else None))
        conn.commit()
        print("DEBUG: Commit successful")
    except Exception as e:
        print(f"DEBUG: DATABASE ERROR CAUGHT: {str(e)}")
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")
    finally:
        cur.close()
        conn.close()

    token = jwt.encode({"sub": cccd_number, "role": "TECHNICIAN"}, JWT_SECRET, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "cccd_number": cccd_number}

@app.post("/api/ekyc/login", response_model=TokenResponse)
async def login_ekyc(
    file: UploadFile = File(...),
    chip_face_base64: str = Form(None)
):
    contents = await file.read()
    nparr = np.frombuffer(contents, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    faces = face_app.get(img) # assume whole image for login
    if len(faces) == 0: raise HTTPException(status_code=400, detail="No face detected")
    current_embedding = faces[0].embedding

    # Need OCR to identify who is logging in
    ocr_result, _ = ocr(img)
    full_text = " ".join([line[1] for line in ocr_result])
    cccd_match = re.search(r'\b\d{12}\b', full_text)
    if not cccd_match: raise HTTPException(status_code=400, detail="Could not identify CCCD")
    cccd_number = cccd_match.group(0)

    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT face_embedding_encrypted, role_title FROM local_employees WHERE id_card_hash = %s", (hashlib.sha256(cccd_number.encode()).hexdigest(),))
    row = cur.fetchone()
    if not row:
        cur.close(); conn.close()
        raise HTTPException(status_code=404, detail="User not found")
    
    stored_embedding = np.fromstring(decrypt_aes(row[0]), sep=',')
    role_title = row[1]
    
    # Verify against camera
    if cos_sim(current_embedding, stored_embedding) < 0.6:
        # If camera match fails, try verifying against chip_face_base64 if provided
        if chip_face_base64:
             chip_embedding = get_embedding_from_base64(chip_face_base64)
             if chip_embedding is not None and cos_sim(current_embedding, chip_embedding) >= 0.6:
                 # Success! (Continue)
                 pass
             else:
                 cur.close(); conn.close()
                 raise HTTPException(status_code=401, detail="Face mismatch with chip")
        else:
            cur.close(); conn.close()
            raise HTTPException(status_code=401, detail="Face mismatch")

    token = jwt.encode({"sub": cccd_number, "role": role_title}, JWT_SECRET, algorithm="HS256")
    cur.close(); conn.close()
    return {"access_token": token, "token_type": "bearer", "cccd_number": cccd_number}

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "auth-ekyc-service"}
