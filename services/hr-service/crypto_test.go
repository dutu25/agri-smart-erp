package main

import (
	"testing"
)

func TestAESEncryptionDecryptionHR(t *testing.T) {
	originalText := "EmployeeSalaryAndIDCard123"
	encrypted, err := EncryptAES(originalText)
	if err != nil {
		t.Fatalf("Failed to encrypt: %v", err)
	}
	decrypted, err := DecryptAES(encrypted)
	if err != nil {
		t.Fatalf("Failed to decrypt: %v", err)
	}
	if decrypted != originalText {
		t.Errorf("Expected '%s', got '%s'", originalText, decrypted)
	}
}

func TestDecryptInvalidHex(t *testing.T) {
	_, err := DecryptAES("some:invalid:hex")
	if err == nil {
		t.Errorf("Expected error when decrypting invalid hex, got nil")
	} else {
		t.Logf("Got expected error: %v", err)
	}
}
