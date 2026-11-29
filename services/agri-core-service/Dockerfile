FROM golang:1.26-alpine AS builder
WORKDIR /app
COPY services/agri-core-service/go.mod ./
COPY pkg/ /app/pkg/
RUN go mod download
COPY services/agri-core-service/ .
RUN CGO_ENABLED=0 GOOS=linux go build -o /server .

FROM alpine:latest
WORKDIR /root/
COPY --from=builder /server .
CMD ["./server"]
