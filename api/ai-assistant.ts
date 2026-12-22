import {
  handleAiAssistantHttp,
  type HttpLikeRequest,
  type HttpLikeResponse,
} from './_shared/aiAssistantCore.ts';

export const config = {
  maxDuration: 30,
};

export default async function handler(
  req: HttpLikeRequest,
  res: HttpLikeResponse
): Promise<void> {
  await handleAiAssistantHttp(req, res);
}
