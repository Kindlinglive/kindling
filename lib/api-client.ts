import { z } from "zod";
import { apiErrorSchema } from "@/lib/schemas/common";

export class ApiRequestError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
    this.name = "ApiRequestError";
  }
}

async function request<T extends z.ZodTypeAny>(
  path: string,
  schema: T,
  init?: RequestInit
): Promise<z.infer<T>> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const parsedError = apiErrorSchema.safeParse(body);
    if (parsedError.success) {
      throw new ApiRequestError(
        parsedError.data.error.code,
        parsedError.data.error.message,
        res.status
      );
    }
    throw new ApiRequestError("internal_error", "Unexpected error", res.status);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiRequestError(
      "validation_failed",
      `Response for ${path} did not match expected schema: ${parsed.error.message}`,
      res.status
    );
  }

  return parsed.data;
}

/**
 * Typed fetch wrapper. Components should never call `fetch` directly against
 * our own API — this validates every response against its Zod schema so a
 * backend contract change fails loudly instead of silently breaking the UI.
 */
export const apiClient = {
  get: <T extends z.ZodTypeAny>(path: string, schema: T) => request(path, schema),
  post: <T extends z.ZodTypeAny>(path: string, schema: T, data?: unknown) =>
    request(path, schema, { method: "POST", body: data ? JSON.stringify(data) : undefined }),
  patch: <T extends z.ZodTypeAny>(path: string, schema: T, data?: unknown) =>
    request(path, schema, { method: "PATCH", body: data ? JSON.stringify(data) : undefined }),
  delete: <T extends z.ZodTypeAny>(path: string, schema: T) =>
    request(path, schema, { method: "DELETE" }),
};
