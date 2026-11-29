package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"

	"agri-smart-erp/pkg/security"
	"github.com/gin-gonic/gin"
	"gonum.org/v1/gonum/mat"
)

type Employee struct {
	ID                     string `json:"id"`
	FullName               string `json:"full_name"`
	Phone                  string `json:"phone"`
	IDCard                 string `json:"id_card"`
	IDCardHash             string `json:"id_card_hash,omitempty"`
	BankAccount            string `json:"bank_account"`
	BaseSalary             string `json:"base_salary"`
	RoleTitle              string `json:"role_title"`
	FaceEmbeddingEncrypted string `json:"face_embedding_encrypted"`
}

func hashIDCard(idCard string) string {
	hasher := sha256.New()
	hasher.Write([]byte(idCard))
	return hex.EncodeToString(hasher.Sum(nil))
}

func cosineSimilarity(a, b []float64) float64 {
	vecA := mat.NewVecDense(len(a), a)
	vecB := mat.NewVecDense(len(b), b)
	return mat.Dot(vecA, vecB) / (mat.Norm(vecA, 2) * mat.Norm(vecB, 2))
}

func getRoles(c *gin.Context) {
	rows, err := db.Query("SELECT title FROM roles")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Không thể lấy danh sách chức vụ"})
		return
	}
	defer rows.Close()

	var roles []string
	for rows.Next() {
		var role string
		if err := rows.Scan(&role); err == nil {
			roles = append(roles, role)
		}
	}

	c.JSON(http.StatusOK, roles)
}

func verifyFace(c *gin.Context) {
	var req struct {
		Embedding []float64 `json:"embedding"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid data"})
		return
	}

	rows, err := db.Query("SELECT id, full_name_encrypted, face_embedding_encrypted FROM local_employees")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	for rows.Next() {
		var id, nameEnc, faceEnc string
		rows.Scan(&id, &nameEnc, &faceEnc)
		var storedEmbedding []float64
		if len(storedEmbedding) == len(req.Embedding) && len(req.Embedding) > 0 {
			sim := cosineSimilarity(req.Embedding, storedEmbedding)
			if sim > 0.95 {
				name, _ := security.DecryptAES(nameEnc)
				c.JSON(http.StatusOK, gin.H{"status": "match", "employee_id": id, "name": name})
				return
			}
		}
	}
	c.JSON(http.StatusUnauthorized, gin.H{"message": "No match found"})
}

func getEmployees(c *gin.Context) {
	rows, err := db.Query("SELECT id, full_name_encrypted, phone_encrypted, id_card_encrypted, bank_account_encrypted, base_salary_encrypted, face_embedding_encrypted, role_title FROM local_employees")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var employees = []Employee{}
	for rows.Next() {
		var e Employee
		var fnEnc, phEnc, idEnc, baEnc, bsEnc string
		if err := rows.Scan(&e.ID, &fnEnc, &phEnc, &idEnc, &baEnc, &bsEnc, &e.FaceEmbeddingEncrypted, &e.RoleTitle); err != nil {
			continue
		}
		var err error
		e.FullName, err = security.DecryptAES(fnEnc)
		if err != nil { 
            fmt.Printf("Decrypt err (fnEnc: %s): %v\n", fnEnc, err)
            e.FullName = "[INVALID_DATA]" 
        }
		e.Phone, err = security.DecryptAES(phEnc)
		if err != nil { 
            fmt.Printf("Decrypt err (phEnc: %s): %v\n", phEnc, err)
            e.Phone = "[INVALID_DATA]" 
        }
		e.IDCard, err = security.DecryptAES(idEnc)
		if err != nil { 
            fmt.Printf("Decrypt err (idEnc: %s): %v\n", idEnc, err)
            e.IDCard = "[INVALID_DATA]" 
        }
		e.BankAccount, err = security.DecryptAES(baEnc)
		if err != nil { 
            fmt.Printf("Decrypt err (baEnc: %s): %v\n", baEnc, err)
            e.BankAccount = "[INVALID_DATA]" 
        }
		e.BaseSalary, err = security.DecryptAES(bsEnc)
		if err != nil { 
            fmt.Printf("Decrypt err (bsEnc: %s): %v\n", bsEnc, err)
            e.BaseSalary = "[INVALID_DATA]" 
        }
		employees = append(employees, e)

		fmt.Printf("Total employees fetched: %d\n", len(employees))
	}
	c.JSON(http.StatusOK, employees)
}

func createEmployee(c *gin.Context) {
	var e Employee
	if err := c.ShouldBindJSON(&e); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	fnEnc, err := security.EncryptAES(e.FullName)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt FullName"})
		return
	}
	phEnc, err := security.EncryptAES(e.Phone)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt Phone"})
		return
	}
	idEnc, err := security.EncryptAES(e.IDCard)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt IDCard"})
		return
	}
	baEnc, err := security.EncryptAES(e.BankAccount)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt BankAccount"})
		return
	}
	bsEnc, err := security.EncryptAES(e.BaseSalary)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt BaseSalary"})
		return
	}
	idHash := hashIDCard(e.IDCard)

	query := `INSERT INTO local_employees (full_name_encrypted, phone_encrypted, id_card_encrypted, id_card_hash, bank_account_encrypted, base_salary_encrypted, face_embedding_encrypted) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`
	err = db.QueryRow(query, fnEnc, phEnc, idEnc, idHash, baEnc, bsEnc, e.FaceEmbeddingEncrypted).Scan(&e.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	e.IDCardHash = idHash
	c.JSON(http.StatusCreated, e)
}

func updateEmployee(c *gin.Context) {
	id := c.Param("id")
	var e Employee
	if err := c.ShouldBindJSON(&e); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	fnEnc, _ := security.EncryptAES(e.FullName)
	phEnc, _ := security.EncryptAES(e.Phone)
	idEnc, _ := security.EncryptAES(e.IDCard)
	baEnc, _ := security.EncryptAES(e.BankAccount)
	bsEnc, _ := security.EncryptAES(e.BaseSalary)
	idHash := hashIDCard(e.IDCard)

	query := `UPDATE local_employees SET full_name_encrypted=$1, phone_encrypted=$2, id_card_encrypted=$3, id_card_hash=$4, bank_account_encrypted=$5, base_salary_encrypted=$6, face_embedding_encrypted=$7 WHERE id=$8`
	_, err := db.Exec(query, fnEnc, phEnc, idEnc, idHash, baEnc, bsEnc, e.FaceEmbeddingEncrypted, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	e.ID = id
	c.JSON(http.StatusOK, e)
}

func deleteEmployee(c *gin.Context) {
	_, err := db.Exec("DELETE FROM local_employees WHERE id=$1", c.Param("id"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Employee deleted successfully"})
}