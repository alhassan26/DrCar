import Constants from 'expo-constants';

const API_BASE_URL = Constants.expoConfig?.extra?.apiBaseUrl || 'http://localhost:5000/api';
const BACKEND_URL = API_BASE_URL.replace(/\/api\/?$/, '');

export async function POST(request: Request) {
  const BASE_URL = Constants.expoConfig?.extra?.frontendUrl || new URL(request.url).origin;
  try {
    const body = await request.json();
    const code = body.code as string;
    const codeVerifier = body.codeVerifier as string;
    const flow = body.flow as string; // 'signin' or 'signup'

    if (__DEV__) {
      console.log('[API][token] Incoming payload', {
        hasCode: !!code,
        hasCodeVerifier: !!codeVerifier,
        codeVerifierLength: codeVerifier?.length,
        flow,
      });
    }

    if (!code) {
      return Response.json({ error: 'Authorization code is required' }, { status: 400 });
    }

    // Exchange code with backend
    const backendEndpoint = flow === 'signup' 
      ? `${BACKEND_URL}/api/auth/google/signup-code`
      : `${BACKEND_URL}/api/auth/google/signin-code`;

    const backendResponse = await fetch(backendEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        codeVerifier,
        redirectUri: `${BASE_URL}/api/auth/callback`,
      }),
    });

    const data = await backendResponse.json();

    if (__DEV__) {
      console.log('[API][token] Backend response', {
        status: backendResponse.status,
        success: data?.success,
        hasToken: !!data?.token,
        hasRefresh: !!data?.refreshToken,
        error: data?.error,
      });
    }

    if (!backendResponse.ok) {
      return Response.json(
        { error: data.message || 'Authentication failed' },
        { status: backendResponse.status }
      );
    }

    // Return tokens to client
    return Response.json({
      success: true,
      user: data.user,
      token: data.token,
      refreshToken: data.refreshToken,
    });
  } catch (error: any) {
    console.error('Token exchange error:', error);
    return Response.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
