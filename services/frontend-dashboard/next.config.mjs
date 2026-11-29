/** @type {import('next').NextConfig} */
const nextConfig = {
  rewrites: async () => [
    // { source: '/api/ekyc/:path*', destination: 'http://auth-ekyc-service:8000/api/ekyc/:path*' },
    { source: '/api/ekyc/:path*', destination: 'http://localhost:8000/api/ekyc/:path*' },
    // { source: '/api/agri/:path*', destination: 'http://agri-core-service:8081/api/agri/:path*' },cd
    { source: '/api/agri/:path*', destination: 'http://localhost:8081/api/agri/:path*' },
    // { source: '/api/hr/:path*', destination: 'http://hr-service:8082/api/hr/:path*' },
    { source: '/api/hr/:path*', destination: 'http://localhost:8082/api/hr/:path*' },
    // { source: '/api/finance/:path*', destination: 'http://finance-service:8083/api/finance/:path*' },ß
    { source: '/api/finance/local-media/:path*', destination: 'http://localhost:8083/local-media/:path*' },
    { source: '/api/finance/:path*', destination: 'http://localhost:8083/api/finance/:path*' },
    { source: '/api/iot/:path*', destination: 'http://iot-automation-service:8084/api/iot/:path*' },
    { source: '/api/analytics/:path*', destination: 'http://yield-analytics-service:8085/api/analytics/:path*' },
  ],
}

export default nextConfig
