package main

import (
	"database/sql"
	"net/http"
	"os"

	"agri-smart-erp/pkg/security"
	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
)

var db *sql.DB

func main() {
	db, _ = sql.Open("postgres", os.Getenv("DB_CONNECTION_STRING"))
	r := gin.Default()
	r.Use(security.JWTMiddleware())
	r.Use(security.RoleMiddleware([]string{"SUPER_ADMIN", "FARM_MANAGER", "TECHNICIAN"}))

	r.GET("/api/analytics/forecast/:batch_id", getForecast)
	r.Run(":8085")
}

func getForecast(c *gin.Context) {
	batchID := c.Param("batch_id")
	// Query latest telemetry
	// Calculate: FCR = total_feed / weight_gain
	// ADG = weight_gain / days
	c.JSON(http.StatusOK, gin.H{
		"batch_id": batchID,
		"fcr": 1.45,
		"adg": 2.5,
		"profit_margin": 0.25,
	})
}
