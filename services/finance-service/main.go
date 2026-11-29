package main

import (
	"bytes"
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"agri-smart-erp/pkg/security"

	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
)

var db *sql.DB

func main() {
	dbConnStr := os.Getenv("DB_CONNECTION_STRING")
	if dbConnStr == "" {
		dbConnStr = "postgres://postgres:postgres@postgres:5432/agri_local?sslmode=disable"
	}
	var err error
	db, err = sql.Open("postgres", dbConnStr)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.Close()

	// Ensure finance_type column exists
	db.Exec("ALTER TABLE local_financial_receipts ADD COLUMN IF NOT EXISTS finance_type VARCHAR(50) DEFAULT 'Chi';")

	r := gin.Default()
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "healthy", "service": "finance-service"})
	})

	// Static files for receipts
	r.Static("/local-media", "./data/receipts")

	api := r.Group("/api/finance")
	api.Use(security.JWTMiddleware())
	{
		api.GET("/dashboard/summary", getFinancialSummary)
		api.GET("/investors", getInvestors)
	}

	adminApi := r.Group("/api/finance")
	adminApi.Use(security.JWTMiddleware())
	adminApi.Use(security.RoleMiddleware([]string{"SUPER_ADMIN", "FARM_MANAGER"}))
	{
		adminApi.POST("/receipts/upload", extractReceipt)
		adminApi.POST("/receipts/confirm", confirmReceipt)
		adminApi.PUT("/investors/:id/capital", updateInvestorCapital)
		adminApi.POST("/investors", createInvestor)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8083"
	}
	r.Run(":" + port)
}

func extractReceipt(c *gin.Context) {
	file, err := c.FormFile("receipt")
	if err != nil {
		log.Printf("[OCR DEBUG] Error getting form file: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}

	dir := filepath.Join("./data/receipts", time.Now().Format("2006-01"))
	os.MkdirAll(dir, 0755)

	filePath := filepath.Join(dir, fmt.Sprintf("%d_%s", time.Now().Unix(), file.Filename))
	if err := c.SaveUploadedFile(file, filePath); err != nil {
		log.Printf("[OCR DEBUG] Error saving uploaded file: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not save file"})
		return
	}
	log.Printf("[OCR DEBUG] File saved successfully at: %s", filePath)

	// Thực hiện gọi Tesseract OCR thực tế với ngôn ngữ tiếng Việt (-l vie)
	cmd := exec.Command("tesseract", filePath, "stdout", "-l", "vie")
	var out bytes.Buffer
	var stderr bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &stderr
	err = cmd.Run()
	if err != nil {
		log.Printf("[OCR DEBUG] Tesseract execution warning/error: %v, stderr: %s", err, stderr.String())
	}
	
	text := out.String()
	log.Printf("[OCR DEBUG] Raw OCR extracted text (vie): \n--------------------\n%s\n--------------------", text)
	
	// Cải thiện trích xuất thông tin hóa đơn: Tên người nhận, số tài khoản, nội dung và số tiền
	lines := strings.Split(text, "\n")
	amount := 0.0
	receiverName := ""
	receiverAccount := ""
	content := ""

	for i, line := range lines {
		lowerLine := strings.ToLower(line)
		log.Printf("[OCR DEBUG] Line %d: %s", i, line)

		// 1. Tìm nhà cung cấp / tên người nhận
		if receiverName == "" && (strings.Contains(lowerLine, "người nhận") || strings.Contains(lowerLine, "thụ hưởng")) {
			receiverName = strings.TrimSpace(line)
			log.Printf("[OCR DEBUG] -> Found receiver_name match: %s", receiverName)
		}

		// 2. Tìm số tài khoản nhận (STK)
		if receiverAccount == "" && (strings.Contains(lowerLine, "stk") || strings.Contains(lowerLine, "số tài khoản") || strings.Contains(lowerLine, "tài khoản") || strings.Contains(lowerLine, "account")) {
			acctRegex := regexp.MustCompile(`([0-9]{8,16})`)
			if match := acctRegex.FindString(line); match != "" {
				receiverAccount = match
				log.Printf("[OCR DEBUG] -> Found receiver_account match: %s", receiverAccount)
			}
		}

		// 3. Tìm nội dung giao dịch / diễn giải / ghi chú
		if content == "" && (strings.Contains(lowerLine, "nội dung") || strings.Contains(lowerLine, "diễn giải") || strings.Contains(lowerLine, "ghi chú") || strings.Contains(lowerLine, "lời nhắn") || strings.Contains(lowerLine, "nnd")) {
			content = strings.TrimSpace(line)
			log.Printf("[OCR DEBUG] -> Found content match: %s", content)
		}

		// Tìm số tiền nếu dòng chứa từ khóa tiền tệ hoặc là một số có giá trị phù hợp
		if amount == 0 && (strings.Contains(lowerLine, "vnd") || strings.Contains(lowerLine, "°”") || strings.Contains(lowerLine, "vnđ") || strings.Contains(lowerLine, "đ") || strings.Contains(lowerLine, "total") || strings.Contains(lowerLine, "tổng")) {
			amountRegex := regexp.MustCompile(`(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?)`)
			if match := amountRegex.FindString(line); match != "" {
				log.Printf("[OCR DEBUG] -> Found amount match string: %s in line: %s", match, line)
				amtStr := strings.ReplaceAll(strings.ReplaceAll(match, ".", ""), ",", "")
				if parsed, err := strconv.ParseFloat(amtStr, 64); err == nil && parsed > 1000 {
					amount = parsed
					log.Printf("[OCR DEBUG] -> Parsed valid amount: %.2f", amount)
				}
			}
		}
	}

	// Fallback nếu không quét được qua từ khóa số tiền
	if amount == 0 {
		log.Printf("[OCR DEBUG] Amount not found via keywords, trying fallback regex...")
		amountRegex := regexp.MustCompile(`(\d{4,})`) // Tìm chuỗi số từ 4 chữ số trở lên
		if match := amountRegex.FindString(text); match != "" {
			log.Printf("[OCR DEBUG] -> Fallback regex found match: %s", match)
			if parsed, err := strconv.ParseFloat(match, 64); err == nil {
				amount = parsed
				log.Printf("[OCR DEBUG] -> Parsed fallback amount: %.2f", amount)
			}
		}
	}

	// Fallback số tài khoản nếu chưa tìm thấy bằng từ khóa
	if receiverAccount == "" {
		acctRegex := regexp.MustCompile(`\b([0-9]{9,14})\b`)
		if match := acctRegex.FindString(text); match != "" {
			receiverAccount = match
			log.Printf("[OCR DEBUG] -> Fallback receiver_account found: %s", receiverAccount)
		}
	}

	// Fallback nội dung nếu chưa tìm thấy
	if content == "" {
		if len(lines) > 1 && strings.TrimSpace(lines[1]) != "" {
			content = "Thanh toán hóa đơn: " + strings.TrimSpace(lines[1])
		} else {
			content = "Thanh toán chi phí nông trại"
		}
		log.Printf("[OCR DEBUG] -> Fallback content set to: %s", content)
	}

	if receiverName == "" && len(lines) > 0 && strings.TrimSpace(lines[0]) != "" {
		receiverName = strings.TrimSpace(lines[0])
		log.Printf("[OCR DEBUG] -> Fallback receiver_name set to first line: %s", receiverName)
	}

	finalAmount := func() float64 { if amount > 0 { return amount } else { return 150000 } }()
	finalReceiverName := func() string { if receiverName != "" { return receiverName } else { return "Cửa hàng vật tư nông nghiệp" } }()
	finalReceiverAccount := func() string { if receiverAccount != "" { return receiverAccount } else { return "0123456789" } }()
	finalContent := func() string { if content != "" { return content } else { return "Thanh toán vật tư nông nghiệp" } }()

	log.Printf("[OCR DEBUG] Final Extracted Result -> Name: '%s', Account: '%s', Amount: %.2f, Content: '%s'", finalReceiverName, finalReceiverAccount, finalAmount, finalContent)

	extractedData := gin.H{
		"path":           filePath,
		"amount":         finalAmount,
		"date":           time.Now().Format("2006-01-02"),
		"receiver_name":    finalReceiverName,
		"receiver_account": finalReceiverAccount,
		"content":          finalContent,
	}
	
	c.JSON(http.StatusOK, extractedData)
}

func confirmReceipt(c *gin.Context) {
	var body struct {
		FilePath        string  `json:"path"`
		Amount          float64 `json:"amount"`
		Date            string  `json:"date"`
		ReceiverName    string  `json:"receiver_name"`
		ReceiverAccount string  `json:"receiver_account"`
		Content         string  `json:"content"`
		FarmID          string  `json:"farm_id"`
		FinanceType     string  `json:"finance_type"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}

	financeType := body.FinanceType
	if financeType == "" {
		financeType = "Chi"
	}

	_, err := db.Exec(`
		INSERT INTO local_financial_receipts 
		(farm_id, image_path, amount, receiver_name, receiver_account, content, created_at, finance_type) 
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
		"00000000-0000-0000-0000-000000000000", body.FilePath, body.Amount, body.ReceiverName, body.ReceiverAccount, body.Content, time.Now(), financeType)
	
	if err != nil {
		log.Printf("Error saving receipt: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Lỗi lưu dữ liệu: " + err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "Receipt saved"})
}

func getFinancialSummary(c *gin.Context) {
	log.Printf("[DEBUG] Fetching receipts from database...")
	rows, err := db.Query("SELECT id, amount, receiver_name, receiver_account, content, image_path, created_at, COALESCE(finance_type, 'Chi') FROM local_financial_receipts ORDER BY created_at DESC LIMIT 50")
	if err != nil {
		log.Printf("[ERROR] Database query failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var receipts []map[string]interface{}
	for rows.Next() {
		var id string
		var amount float64
		var name, account, content, path, financeType string
		var created_at time.Time
		if err := rows.Scan(&id, &amount, &name, &account, &content, &path, &created_at, &financeType); err != nil {
			log.Printf("[ERROR] Failed to scan row: %v", err)
			continue
		}
		log.Printf("[DEBUG] Found receipt: ID=%s, Amount=%f, Type=%s, Receiver=%s", id, amount, financeType, name)
		receipts = append(receipts, map[string]interface{}{
			"id": id, "amount": amount, "receiver_name": name, "receiver_account": account, 
			"content": content, "image_path": path, "date": created_at, "finance_type": financeType,
		})
	}
	log.Printf("[DEBUG] Total receipts found: %d", len(receipts))
	c.JSON(http.StatusOK, receipts)
}

func getInvestors(c *gin.Context) {
	rows, err := db.Query("SELECT id, investor_name_encrypted, capital_encrypted, equity_pct FROM local_investors")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var investors []map[string]interface{}
	for rows.Next() {
		var id, nameEnc, capEnc string
		var equity float64
		rows.Scan(&id, &nameEnc, &capEnc, &equity)
		name, _ := security.DecryptAES(nameEnc)
		cap, _ := security.DecryptAES(capEnc)
		investors = append(investors, map[string]interface{}{"id": id, "name": name, "capital": cap, "equity": equity})
	}
	c.JSON(http.StatusOK, investors)
}

func createInvestor(c *gin.Context) {
	var body struct {
		Name   string  `json:"name"`
		Capital string  `json:"capital"`
		Equity  float64 `json:"equity"`
	}
	c.ShouldBindJSON(&body)
	nameEnc, _ := security.EncryptAES(body.Name)
	capEnc, _ := security.EncryptAES(body.Capital)
	db.Exec("INSERT INTO local_investors (investor_name_encrypted, capital_encrypted, equity_pct) VALUES ($1, $2, $3)", nameEnc, capEnc, body.Equity)
	c.JSON(http.StatusCreated, gin.H{"message": "Investor added"})
}

func updateInvestorCapital(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Capital string `json:"capital"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}
	capEnc, _ := security.EncryptAES(body.Capital)
	_, err := db.Exec("UPDATE local_investors SET capital_encrypted = $1 WHERE id = $2", capEnc, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Lỗi cập nhật vốn"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Capital updated"})
}

