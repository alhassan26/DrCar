import Constants from 'expo-constants';

const GOOGLE_CLIENT_ID = Constants.expoConfig?.extra?.googleWebClientId || Constants.expoConfig?.extra?.googleClientId;
const APP_SCHEME = 'drcar://';

export async function GET(request: Request) {
  if (!GOOGLE_CLIENT_ID) {
    return Response.json(
      { error: 'Missing Google OAuth configuration' },
      { status: 500 }
    );
  }

  const url = new URL(request.url);
  
  const configuredFrontendUrl = Constants.expoConfig?.extra?.frontendUrl;

  // Auto-detect our own base URL from the request, but prefer configured URL
  const BASE_URL = configuredFrontendUrl || `${url.protocol}//${url.host}`;
  
  const redirectUri = url.searchParams.get('redirect_uri');
  
  const isExpoGo = redirectUri?.startsWith('exp://') || redirectUri?.startsWith('exps://');

  const allowedHosts = new Set<string>();
  allowedHosts.add(url.host);
  allowedHosts.add('localhost'); // Allow localhost for development
  allowedHosts.add('127.0.0.1'); // Allow 127.0.0.1 for development
  if (configuredFrontendUrl) {
    try {
      allowedHosts.add(new URL(configuredFrontendUrl).host);
    } catch {}
  }

  // Determine platform based on redirect_uri
  let platform: string;
  if (redirectUri?.startsWith(APP_SCHEME) || isExpoGo) {
    platform = 'mobile';
  } else {
    try {
      const redirectHost = new URL(redirectUri ?? '').host;
      if (redirectHost && allowedHosts.has(redirectHost)) {
        platform = 'web';
      } else {
        return Response.json({ error: 'Invalid redirect_uri' }, { status: 400 });
      }
    } catch {
      return Response.json({ error: 'Invalid redirect_uri' }, { status: 400 });
    }
  }

  // Encode platform into state so callback knows where to redirect
  const originalState = url.searchParams.get('state') || '';
  const state = `${platform}|${originalState}`;

  // Build Google OAuth URL - Google will redirect to our callback endpoint
  const googleOAuthParams = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: `${BASE_URL}/api/auth/callback`,
    response_type: 'code',
    scope: url.searchParams.get('scope') || 'openid profile email',
    state: state,
    code_challenge: url.searchParams.get('code_challenge') || '',
    code_challenge_method: url.searchParams.get('code_challenge_method') || 'S256',
    prompt: 'select_account',
  });

  const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?${googleOAuthParams.toString()}`;
  
  return Response.redirect(googleAuthUrl);
}
