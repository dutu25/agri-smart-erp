package main

import (
	"database/sql"
	"log"
	"net/http"
	"os"
	"time"

	"agri-smart-erp/pkg/security"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
)

var db *sql.DB

func main() {
	dbConnStr := os.Getenv("DB_CONNECTION_STRING")
	if dbConnStr == "" {
		dbConnStr = "postgres://postgres:postgres@localhost:5432/agri_local?sslmode=disable"
	}
	var err error
	db, err = sql.Open("postgres", dbConnStr)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.Close()

	r := gin.Default()
	r.Use(cors.New(cors.Config{
        AllowOrigins:     []string{"http://localhost:3000"},
        AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
        AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
        ExposeHeaders:    []string{"Content-Length"},
        AllowCredentials: true,
        MaxAge:           12 * time.Hour,
    }))
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "healthy", "service": "hr-service"})
	})

	api := r.Group("/api/hr")
	api.Use(security.JWTMiddleware())
	api.GET("/roles", getRoles)
	{
		api.GET("/employees", getEmployees)
		api.GET("/advances", getAdvances)
		api.GET("/leaves", getLeaves)
	}

	adminApi := r.Group("/api/hr")
	adminApi.Use(security.JWTMiddleware())
	adminApi.Use(security.RoleMiddleware([]string{"SUPER_ADMIN", "FARM_MANAGER"}))
	{
		adminApi.POST("/employees", createEmployee)
		adminApi.PUT("/employees/:id", updateEmployee)
		adminApi.DELETE("/employees/:id", deleteEmployee)
		adminApi.POST("/advances", createAdvance)
		adminApi.PUT("/advances/:id/status", updateAdvanceStatus)
		adminApi.POST("/leaves", createLeave)
		adminApi.PUT("/leaves/:id/status", updateLeaveStatus)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8082"
	}
	log.Printf("HR Service running on port %s", port)
	r.Run(":" + port)
}
