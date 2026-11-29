package main

import (
	"os/exec"
	"bytes"
	"log"
)

// performOCR executes Tesseract OCR on a given file path and returns the extracted text
func performOCR(filePath string) string {
	cmd := exec.Command("tesseract", filePath, "stdout", "-l", "vie")
	var out bytes.Buffer
	var stderr bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &stderr
	
	err := cmd.Run()
	if err != nil {
		log.Printf("OCR error: %s, stderr: %s", err, stderr.String())
		return ""
	}
	return out.String()
}
