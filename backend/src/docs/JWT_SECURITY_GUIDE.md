# JWT Security Implementation Guide

## Overview
This document outlines the JWT (JSON Web Token) security implementation for the Car Dealership API.

## Current Implementation

### ✅ Security Features Implemented

1. **Enhanced Token Generation**
   - Unique JWT ID (jti) for token tracking
   - Role-based claims in token payload
   - Configurable issuer and audience validation
   - Proper algorithm specification (HS256)

2. **Token Validation**
   - Algorithm restriction to prevent algorithm confusion attacks
   - Issuer and audience verification
   - Token blacklisting support (requires Redis)
   - Password change invalidation

3. **User Session Management**
   - Last login tracking
   - Last password change tracking
   - Token revocation on logout

4. **Error Handling**
   - Specific error messages in development
   - Generic error messages in production
   - Proper HTTP status codes

## Environment Variables

### Required Variables
```env
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRE=7d
JWT_REFRESH_SECRET=your_refresh_token_secret_here
JWT_REFRESH_EXPIRE=30d
JWT_ISSUER=car-dealership-api
JWT_AUDIENCE=car-dealership-app
```

### Optional Variables
```env
REDIS_URL=redis://localhost:6379  # For token blacklisting
```

## Security Best Practices

### 1. JWT Secret Management
- **Current**: Uses environment variables
- **Recommendation**: Use a cryptographically secure random string (minimum 256 bits)
- **Production**: Store in secure key management service

### 2. Token Expiration
- **Access Token**: 7 days (configurable)
- **Refresh Token**: 30 days (configurable)
- **Recommendation**: Consider shorter access token expiration (1-2 hours) with refresh tokens

### 3. Token Storage (Client-Side)
- **Mobile Apps**: Use secure storage (Keychain/Keystore)
- **Web Apps**: Use httpOnly cookies or secure localStorage
- **Never**: Store in plain text or unsecured locations

### 4. Token Transmission
- **Always**: Use HTTPS in production
- **Format**: Bearer token in Authorization header
- **Never**: Send tokens in URL parameters

## API Endpoints

### Authentication Endpoints
- `POST /api/auth/login` - Login and get access token
- `POST /api/auth/logout` - Logout and blacklist token
- `POST /api/auth/signup` - Register new user
- `POST /api/auth/change-password` - Change password (invalidates old tokens)

### Protected Endpoints
All protected endpoints require:
```
Authorization: Bearer <your_jwt_token>
```

## Token Structure

### Access Token Payload
```json
{
  "id": "user_id",
  "role": "user|admin",
  "iat": 1640995200,
  "exp": 1641600000,
  "jti": "unique_token_id",
  "iss": "car-dealership-api",
  "aud": "car-dealership-app"
}
```

## Security Considerations

### 1. Token Blacklisting
- Requires Redis for optimal performance
- Tokens are blacklisted on logout
- Tokens are invalidated on password change

### 2. Algorithm Security
- Only HS256 algorithm is allowed
- Prevents algorithm confusion attacks
- Issuer and audience validation

### 3. User Verification
- Tokens are validated against current user state
- Unverified users cannot access protected resources
- Deleted users automatically lose access

## Monitoring and Logging

### Security Events to Log
- Failed login attempts
- Token validation failures
- Password changes
- Logout events

### Current Logging
- Authentication middleware errors
- Token generation and validation
- User verification failures

## Production Recommendations

### 1. Enhanced Security
```javascript
// Use stronger JWT secrets (minimum 256 bits)
const crypto = require('crypto');
const jwtSecret = crypto.randomBytes(32).toString('hex');

// Implement rate limiting
const rateLimit = require('express-rate-limit');
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 requests per windowMs
  message: 'Too many authentication attempts'
});
```

### 2. Additional Headers
```javascript
// Add security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"]
    }
  }
}));
```

### 3. Token Refresh Flow
```javascript
// Implement refresh token rotation
const refreshToken = generateRefreshToken(user._id);
// Store refresh token hash in database
// Invalidate old refresh tokens on use
```

## Testing

### Test JWT Implementation
```bash
# Get a JWT token
node test/get-jwt-token.js

# Test protected endpoints
curl -H "Authorization: Bearer <token>" http://localhost:5000/api/protected-endpoint

# Test logout
curl -X POST -H "Authorization: Bearer <token>" http://localhost:5000/api/auth/logout
```

## Troubleshooting

### Common Issues
1. **"Token has expired"** - Request new token via login
2. **"Invalid token"** - Check token format and secret
3. **"Token has been revoked"** - User logged out or password changed
4. **"Account no longer verified"** - User verification status changed

### Debug Mode
Set `NODE_ENV=development` for detailed error messages.

## Future Enhancements

1. **Refresh Token Rotation**: Implement secure refresh token flow
2. **Device Tracking**: Track user devices and sessions
3. **Suspicious Activity Detection**: Monitor for unusual token usage
4. **Multi-Factor Authentication**: Add MFA support
5. **JWT Key Rotation**: Implement periodic secret rotation
