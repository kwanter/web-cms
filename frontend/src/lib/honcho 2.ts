import { Honcho } from '@honcho-ai/sdk';

const honcho = new Honcho({
    workspaceId: 'web-cms-dev',
    apiKey: process.env.HONCHO_API_KEY,
    environment: 'local',
});

export default honcho;