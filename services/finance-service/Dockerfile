# Use a more generic base image or ensure it exists
FROM golang:1.26-alpine AS builder
# Install tesseract and Vietnamese data
RUN apk add --no-cache tesseract-ocr tesseract-ocr-data-vie gcc musl-dev
WORKDIR /app
# Copy the entire root for module resolution
COPY go.mod go.sum ./
COPY pkg/ ./pkg/
COPY services/finance-service/ ./services/finance-service/
WORKDIR /app/services/finance-service
RUN go mod download
RUN CGO_ENABLED=1 GOOS=linux go build -o /server .

FROM alpine:latest
# Install tesseract and Vietnamese data
RUN apk add --no-cache tesseract-ocr tesseract-ocr-data-vie libstdc++
WORKDIR /root/
COPY --from=builder /server .
# Ensure TESSDATA_PREFIX is set correctly
ENV TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata
CMD ["./server"]
