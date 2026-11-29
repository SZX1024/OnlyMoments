export type WorkerEnv = Omit<
  Env,
  "MEDIA" | "ADMIN_PASSWORD" | "SESSION_SECRET" | "IP_HASH_SALT" | "R2_PUBLIC_URL"
> & {
  MEDIA?: R2Bucket;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  IP_HASH_SALT?: string;
  R2_PUBLIC_URL?: string;
};

export interface AppEnv {
  Bindings: WorkerEnv;
  Variables: {
    isAdmin: boolean;
  };
}
