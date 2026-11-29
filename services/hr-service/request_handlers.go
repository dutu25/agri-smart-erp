package main

import (
	"net/http"

	"agri-smart-erp/pkg/security"
	"github.com/gin-gonic/gin"
)

type AdvanceRequest struct {
	ID          string `json:"id"`
	EmployeeID  string `json:"employee_id"`
	RequestType string `json:"request_type"`
	Amount      string `json:"amount"`
	Reason      string `json:"reason"`
	Status      string `json:"status"`
}

type LeaveRequest struct {
	ID         string `json:"id"`
	EmployeeID string `json:"employee_id"`
	StartDate  string `json:"start_date"`
	EndDate    string `json:"end_date"`
	Reason     string `json:"reason"`
	Status     string `json:"status"`
}

func getAdvances(c *gin.Context) {
	rows, err := db.Query("SELECT id, employee_id, request_type, amount_encrypted, reason, status FROM local_advance_requests")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var advances []AdvanceRequest
	for rows.Next() {
		var a AdvanceRequest
		var amtEnc string
		if err := rows.Scan(&a.ID, &a.EmployeeID, &a.RequestType, &amtEnc, &a.Reason, &a.Status); err == nil {
			a.Amount, _ = security.DecryptAES(amtEnc)
			advances = append(advances, a)
		}
	}
	c.JSON(http.StatusOK, advances)
}

func createAdvance(c *gin.Context) {
	var a AdvanceRequest
	if err := c.ShouldBindJSON(&a); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	amtEnc, _ := security.EncryptAES(a.Amount)
	query := `INSERT INTO local_advance_requests (employee_id, request_type, amount_encrypted, reason, status) VALUES ($1, $2, $3, $4, 'PENDING') RETURNING id`
	if err := db.QueryRow(query, a.EmployeeID, a.RequestType, amtEnc, a.Reason).Scan(&a.ID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	a.Status = "PENDING"
	c.JSON(http.StatusCreated, a)
}

// Kiểm tra các file đã đồng bộ chưa và thực hiện cập nhật nếu cần thiết
// Hiện tại các handler đã có logic cơ bản, tôi sẽ thực hiện một số cải tiến để code sạch hơn.

func updateAdvanceStatus(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Status string `json:"status"` // Expecting 'APPROVED' or 'REJECTED'
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
    // Validate status để tránh dữ liệu rác
    if body.Status != "APPROVED" && body.Status != "REJECTED" && body.Status != "PENDING" {
        c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid status"})
        return
    }
	_, err := db.Exec("UPDATE local_advance_requests SET status=$1 WHERE id=$2", body.Status, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Advance status updated to " + body.Status})
}

func getLeaves(c *gin.Context) {
	rows, err := db.Query("SELECT id, employee_id, start_date, end_date, reason, status FROM local_leave_requests")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var leaves []LeaveRequest
	for rows.Next() {
		var l LeaveRequest
		if err := rows.Scan(&l.ID, &l.EmployeeID, &l.StartDate, &l.EndDate, &l.Reason, &l.Status); err == nil {
			leaves = append(leaves, l)
		}
	}
	c.JSON(http.StatusOK, leaves)
}

func createLeave(c *gin.Context) {
	var l LeaveRequest
	if err := c.ShouldBindJSON(&l); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	query := `INSERT INTO local_leave_requests (employee_id, start_date, end_date, reason, status) VALUES ($1, $2, $3, $4, 'PENDING') RETURNING id`
	if err := db.QueryRow(query, l.EmployeeID, l.StartDate, l.EndDate, l.Reason).Scan(&l.ID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	l.Status = "PENDING"
	c.JSON(http.StatusCreated, l)
}

func updateLeaveStatus(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Status string `json:"status"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
    if body.Status != "APPROVED" && body.Status != "REJECTED" && body.Status != "PENDING" {
        c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid status"})
        return
    }
	_, err := db.Exec("UPDATE local_leave_requests SET status=$1 WHERE id=$2", body.Status, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Leave status updated to " + body.Status})
}

