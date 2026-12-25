const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT || process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '';
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS || '';
const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID || '';
const googleIosUrlScheme = googleIosClientId.endsWith('.apps.googleusercontent.com')
  ? `com.googleusercontent.apps.${googleIosClientId.replace('.apps.googleusercontent.com', '')}`
  : null;
const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:5000/api';
const frontendUrl = process.env.EXPO_PUBLIC_FRONTEND_URL || '';
const socketUrl = process.env.EXPO_PUBLIC_SOCKET_URL || apiBaseUrl.replace(/\/api\/?$/, '');
const easOwner = process.env.EAS_OWNER;
const easProjectId = process.env.EAS_PROJECT_ID;
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
const dealershipPhone = process.env.EXPO_PUBLIC_DEALERSHIP_PHONE || '';
const dealershipEmail = process.env.EXPO_PUBLIC_DEALERSHIP_EMAIL || '';

export default {
  expo: {
        name: "DR.Car",
        slug: "dr-car-dealership",
        ...(easOwner ? { owner: easOwner } : {}),
        version: "1.1.7",
        orientation: "portrait",
        icon: "./assets/images/ios-light.png",
        scheme: "drcar",
        userInterfaceStyle: "dark",
        newArchEnabled: true,
        extra: {
            googleClientId: googleWebClientId,
            googleClientIdIos: googleIosClientId,
            googleClientIdAndroid: googleAndroidClientId,
            googleWebClientId,
            apiBaseUrl,
            frontendUrl,
            socketUrl,
            // Default sockets to enabled unless explicitly disabled
            enableSocket: (process.env.EXPO_PUBLIC_ENABLE_SOCKET ?? 'true') === 'true',
            environment: process.env.EXPO_PUBLIC_APP_ENV || process.env.APP_ENV || process.env.NODE_ENV || 'development',
            firebaseProjectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
            dealershipPhone,
            dealershipEmail,
            ...(easProjectId ? { eas: { projectId: easProjectId } } : {})
        },
        ios: {
            supportsTablet: true,
            bundleIdentifier: "com.drcar.dealership",
            associatedDomains: ["applinks:drcar.app"],
            infoPlist: {
                ITSAppUsesNonExemptEncryption: false,
                NSUserNotificationUsageDescription: "We use notifications to keep you informed about updates, offers, and important alerts.",
                UIBackgroundModes: ["fetch", "remote-notification"],
                CFBundleDevelopmentRegion: "en",
                CFBundleAllowMixedLocalizations: false,
                CFBundleURLTypes: [
                    {
                        CFBundleURLSchemes: ["drcar"]
                    },
                    ...(googleIosUrlScheme
                        ? [{ CFBundleURLSchemes: [googleIosUrlScheme] }]
                        : [])
                ]
            },
            icon: {
                dark: "./assets/images/ios-dark.png",
                light: "./assets/images/ios-light.png",
                tinted: "./assets/images/ios-tinted.png"
            }
        },
        android: {
            adaptiveIcon: {
                foregroundImage: "./assets/images/andriod-icon.png",
                monochromeImage: "./assets/images/andriod-icon.png",
                backgroundColor: "#FFFFFF"
            },
            package: "com.drcar.dealership",
            googleServicesFile,
            supportsRTL: false,
            edgeToEdgeEnabled: true,
            notification: {
                icon: "./assets/images/notification-icon.png",
                color: "#FFFFFF",
                useNextNotificationsApi: true
            },
            intentFilters: [
                {
                    action: "VIEW",
                    autoVerify: true,
                    data: [
                        {
                            scheme: "https",
                            host: "drcar.app"
                        },
                        {
                            scheme: "drcar"
                        }
                    ],
                    category: ["BROWSABLE", "DEFAULT"]
                }
            ]
        },
        web: {
            bundler: "metro",
            output: "server",
            favicon: "./assets/images/andriod-icon.png"
        },
        plugins: [
            "expo-font",
            "expo-localization",
            "expo-router",
            "expo-asset",
            "expo-secure-store",
            "expo-notifications",
            [
                "expo-splash-screen",
                {
                    image: "./assets/images/splash-icon.png",
                    imageWidth: 200,
                    resizeMode: "contain",
                    backgroundColor: "#FFFFFF",
                    dark: {
                        image: "./assets/images/splash-icon.png",
                        backgroundColor: "#121212"
                    },
                }
            ],
            "expo-web-browser"
        ],
        experiments: {
            typedRoutes: true
        }
    }
};
