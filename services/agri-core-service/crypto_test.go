package main

import (
	"testing"
)

func TestAESEncryptionDecryption(t *testing.T) {
	originalText := "SecretFarmData123!@#"
	
	encrypted, err := EncryptAES(originalText)
	if err != nil {
		t.Fatalf("Failed to encrypt: %v", err)
	}

	decrypted, err := DecryptAES(encrypted)
	if err != nil {
		t.Fatalf("Failed to decrypt: %v", err)
	}

	if decrypted != originalText {
		t.Errorf("Expected decrypted text to be '%s', got '%s'", originalText, decrypted)
	}
}
