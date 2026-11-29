package main

import (
	"crypto/md5"
	"database/sql"
	"encoding/hex"
	"fmt"
	"log"
	"net/http"
	"os"
	"strconv"

	"agri-smart-erp/pkg/security"
	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
)

var db *sql.DB

func DetermineShardNode(areaID string) int {
	totalShards := 3
	if s := os.Getenv("TOTAL_SHARDS"); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			totalShards = v
		}
	}
	hasher := md5.New()
	hasher.Write([]byte(areaID))
	var hashInt int
	fmt.Sscanf(hex.EncodeToString(hasher.Sum(nil))[:8], "%x", &hashInt)
	return hashInt % totalShards
}

type ProductionArea struct {
	ID        string  `json:"id"`
	FarmID    string  `json:"farm_id"`
	Sector    string  `json:"sector"`
	Name      string  `json:"name"`
	Capacity  float64 `json:"capacity"`
	ShardNode int     `json:"shard_node"`
}

type ProductionBatch struct {
	ID              string  `json:"id"`
	AreaID          string  `json:"area_id"`
	BatchName       string  `json:"batch_name"`
	StartDate       string  `json:"start_date"`
	EndDate         *string `json:"end_date"`
	InitialQuantity int     `json:"initial_quantity"`
	Status          string  `json:"status"`
}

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
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "healthy", "service": "agri-core-service"})
	})

	api := r.Group("/api/agri")
	api.Use(security.JWTMiddleware())
	{
		api.GET("/areas", getAreas)
		api.GET("/batches", getBatches)
	}

	adminApi := r.Group("/api/agri")
	adminApi.Use(security.JWTMiddleware())
	adminApi.Use(security.RoleMiddleware([]string{"SUPER_ADMIN", "FARM_MANAGER"}))
	{
		adminApi.POST("/areas", createArea)
		adminApi.PUT("/areas/:id", updateArea)
		adminApi.DELETE("/areas/:id", deleteArea)

		adminApi.POST("/batches", createBatch)
		adminApi.PUT("/batches/:id", updateBatch)
		adminApi.DELETE("/batches/:id", deleteBatch)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	log.Printf("Agri Core Service running on port %s", port)
	r.Run(":" + port)
}

func getAreas(c *gin.Context) {
	rows, err := db.Query("SELECT id, farm_id, sector, name, capacity FROM production_areas")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var areas []ProductionArea
	for rows.Next() {
		var a ProductionArea
		if err := rows.Scan(&a.ID, &a.FarmID, &a.Sector, &a.Name, &a.Capacity); err == nil {
			a.ShardNode = DetermineShardNode(a.ID)
			areas = append(areas, a)
		}
	}
	c.JSON(http.StatusOK, areas)
}

func createArea(c *gin.Context) {
	var a ProductionArea
	if err := c.ShouldBindJSON(&a); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	query := `INSERT INTO production_areas (farm_id, sector, name, capacity) VALUES ($1, $2, $3, $4) RETURNING id`
	if err := db.QueryRow(query, a.FarmID, a.Sector, a.Name, a.Capacity).Scan(&a.ID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	a.ShardNode = DetermineShardNode(a.ID)
	c.JSON(http.StatusCreated, a)
}

func updateArea(c *gin.Context) {
	id := c.Param("id")
	var a ProductionArea
	if err := c.ShouldBindJSON(&a); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	_, err := db.Exec(`UPDATE production_areas SET farm_id=$1, sector=$2, name=$3, capacity=$4 WHERE id=$5`, a.FarmID, a.Sector, a.Name, a.Capacity, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	a.ID = id
	a.ShardNode = DetermineShardNode(id)
	c.JSON(http.StatusOK, a)
}

func deleteArea(c *gin.Context) {
	_, err := db.Exec("DELETE FROM production_areas WHERE id=$1", c.Param("id"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Area deleted successfully"})
}

func getBatches(c *gin.Context) {
	rows, err := db.Query("SELECT id, area_id, batch_name, start_date, end_date, initial_quantity, status FROM production_batch_seasons")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var batches []ProductionBatch
	for rows.Next() {
		var b ProductionBatch
		if err := rows.Scan(&b.ID, &b.AreaID, &b.BatchName, &b.StartDate, &b.EndDate, &b.InitialQuantity, &b.Status); err == nil {
			batches = append(batches, b)
		}
	}
	c.JSON(http.StatusOK, batches)
}

func createBatch(c *gin.Context) {
	var b ProductionBatch
	if err := c.ShouldBindJSON(&b); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	query := `INSERT INTO production_batch_seasons (area_id, batch_name, start_date, end_date, initial_quantity, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`
	if err := db.QueryRow(query, b.AreaID, b.BatchName, b.StartDate, b.EndDate, b.InitialQuantity, b.Status).Scan(&b.ID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, b)
}

func updateBatch(c *gin.Context) {
	id := c.Param("id")
	var b ProductionBatch
	if err := c.ShouldBindJSON(&b); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	_, err := db.Exec(`UPDATE production_batch_seasons SET area_id=$1, batch_name=$2, start_date=$3, end_date=$4, initial_quantity=$5, status=$6 WHERE id=$7`, b.AreaID, b.BatchName, b.StartDate, b.EndDate, b.InitialQuantity, b.Status, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	b.ID = id
	c.JSON(http.StatusOK, b)
}

func deleteBatch(c *gin.Context) {
	_, err := db.Exec("DELETE FROM production_batch_seasons WHERE id=$1", c.Param("id"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Batch deleted successfully"})
}
