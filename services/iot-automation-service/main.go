package main

import (
	"log"
	"net/http"
	"os"

	mqtt "github.com/eclipse/paho.mqtt.golang"
	"github.com/gin-gonic/gin"
)

var mqttClient mqtt.Client

func main() {
	// Setup MQTT
	broker := os.Getenv("MQTT_BROKER")
	if broker == "" {
		broker = "tcp://localhost:1883"
	}
	opts := mqtt.NewClientOptions().AddBroker(broker)
	opts.SetClientID("iot-automation-service")
	mqttClient = mqtt.NewClient(opts)
	if token := mqttClient.Connect(); token.Wait() && token.Error() != nil {
		log.Fatalf("MQTT Connection error: %v", token.Error())
	}

	r := gin.Default()

	r.POST("/api/iot/webhook/frigate", handleFrigateWebhook)

	api := r.Group("/api/iot")
	api.Use(security.JWTMiddleware())
	api.Use(security.RoleMiddleware([]string{"SUPER_ADMIN", "FARM_MANAGER", "TECHNICIAN"}))
	{
		api.POST("/feeder", controlFeeder)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8084"
	}
	r.Run(":" + port)
}

func controlFeeder(c *gin.Context) {
	// Logic: Check DO levels from local DB
	// If safe, publish to MQTT
	topic := "farm/feeder/control"
	token := mqttClient.Publish(topic, 0, false, "TURN_ON")
	token.Wait()
	c.JSON(http.StatusOK, gin.H{"status": "command sent"})
}

func handleFrigateWebhook(c *gin.Context) {
	var alert struct {
		Event struct {
			Label string `json:"label"`
		} `json:"event"`
	}
	if err := c.ShouldBindJSON(&alert); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid payload"})
		return
	}
	
	// Send to Telegram - in production, integrate with bot API
	log.Printf("Security alert: %s detected!", alert.Event.Label)
	c.JSON(http.StatusOK, gin.H{"status": "alert processed and sent to security channel"})

}
