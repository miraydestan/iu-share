import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const envGoogleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim();

  return {
    ...config,
    name: config.name ?? 'Vefalaş',
    slug: config.slug ?? 'vefalas',
    android: {
      ...config.android,
      googleServicesFile:
        envGoogleServicesFile && envGoogleServicesFile.length > 0
          ? envGoogleServicesFile
          : config.android?.googleServicesFile ?? './google-services.json',
    },
  };
};
