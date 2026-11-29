code = '''\
'use client';
import React, { useState, useRef, useEffect } from 'react';
import { Camera, UserCheck, RefreshCw, UploadCloud, UserPlus, LogIn, CheckCircle, AlertCircle, VideoOff } from 'lucide-react';

export default function CCCDFaceScanner({ defaultMode = 'LOGIN' }: { defaultMode?: 'LOGIN' | 'ADD_EMPLOYEE' }) {
  const [mode, setMode] = useState<'LOGIN' | 'ADD_EMPLOYEE'>(defaultMode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraActive(true);
    } catch (e) { setError("Không thể bật camera."); }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const captureAndProcess = async () => {
    if (!videoRef.current || !cameraActive) return setError("Vui lòng bật camera.");
    setLoading(true); setError(null); setResult(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth || 640;
      canvas.height = videoRef.current.videoHeight || 480;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.9));
      if (!blob) throw new Error("Lỗi chụp ảnh.");

      const fd = new FormData();
      fd.append('file', blob, 'capture.jpg');
      let ep = mode === 'LOGIN' ? '/api/ekyc/login' : `/api/ekyc/register?name=${encodeURIComponent(fullName)}&phone=${encodeURIComponent(phone)}`;
      if (mode === 'ADD_EMPLOYEE' && (!fullName || !phone)) throw new Error("Nhập đủ Họ tên & SĐT.");

      const res = await fetch(ep, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Thất bại.");
      setResult(data);
      if (mode === 'LOGIN') localStorage.setItem('token', data.access_token);
      else { setFullName(''); setPhone(''); }
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-blue-600" /> eKYC & Khuôn mặt
        </h2>
        <div className="flex bg-slate-100 p-1 rounded-xl">
          <button onClick={() => { setMode('LOGIN'); setResult(null); }} className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${mode === 'LOGIN' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'}`}>
            <LogIn className="w-3.5 h-3.5" /> Đăng nhập
          </button>
          <button onClick={() => { setMode('ADD_EMPLOYEE'); setResult(null); }} className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${mode === 'ADD_EMPLOYEE' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'}`}>
            <UserPlus className="w-3.5 h-3.5" /> Thêm NS
          </button>
        </div>
      </div>
      {mode === 'ADD_EMPLOYEE' && (
        <div className="grid grid-cols-2 gap-3 mb-4">
          <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Họ tên..." className="px-3 py-2 text-sm border rounded-lg" />
          <input type="text" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Số điện thoại..." className="px-3 py-2 text-sm border rounded-lg" />
        </div>
      )}
      <div className="relative bg-slate-950 w-full h-64 rounded-xl mb-4 overflow-hidden flex items-center justify-center">
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        {!cameraActive && <Camera className="w-10 h-10 text-slate-600 absolute" />}
      </div>
      {error && <div className="mb-4 p-3 bg-red-50 text-red-700 text-sm rounded-xl flex items-center gap-2"><AlertCircle className="w-4 h-4" />{error}</div>}
      {result && <div className="mb-4 p-3 bg-emerald-50 text-emerald-800 text-sm rounded-xl flex items-center gap-2"><CheckCircle className="w-4 h-4" />Thành công! CCCD: {result.cccd_number}</div>}
      <div className="flex gap-2">
        {!cameraActive ? (
          <button onClick={startCamera} className="bg-slate-800 text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2"><Camera className="w-4 h-4" /> Bật Cam</button>
        ) : (
          <button onClick={stopCamera} className="bg-rose-100 text-rose-700 px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2"><VideoOff className="w-4 h-4" /> Tắt Cam</button>
        )}
        <button onClick={captureAndProcess} disabled={loading || !cameraActive} className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
          {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />} {mode === 'LOGIN' ? 'Xác thực Đăng nhập' : 'Đăng ký eKYC'}
        </button>
      </div>
    </div>
  );
}
'''
with open("services/frontend-dashboard/src/components/CCCDFaceScanner.tsx", "w") as f:
    f.write(code)
print("SUCCESS")
