import Constants from 'expo-constants';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const BASE_URL = Constants.expoConfig?.extra?.frontendUrl || url.origin;
  const APP_SCHEME = 'drcar://';
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  const combinedState = url.searchParams.get('state');

  if (!combinedState) {
    return Response.json({ error: 'Invalid state' }, { status: 400 });
  }

  // Extract platform and original state
  const [platform, ...stateParts] = combinedState.split('|');
  const originalState = stateParts.join('|');

  // Build redirect params
  const redirectParams = new URLSearchParams();
  if (code) {
    redirectParams.set('code', code);
  }
  if (error) {
    redirectParams.set('error', error);
  }
  if (originalState) {
    redirectParams.set('state', originalState);
  }

  // Redirect back to the appropriate platform
  const redirectUrl = platform === 'web'
    ? `${BASE_URL}?${redirectParams.toString()}`
    : `${APP_SCHEME}?${redirectParams.toString()}`;

  return Response.redirect(redirectUrl);
}
