import type {
  Activity, Application, ApplicationAnswer, CandidateProfile, CoverLetter, InterviewPrep, Job, JobMatch,
  JobPreferences, MasterResume, Notification, TailoredResume,
} from "@/lib/types";

export interface CollectionMap {
  candidate_profiles: CandidateProfile;
  master_resumes: MasterResume;
  jobs: Job;
  job_matches: JobMatch;
  tailored_resumes: TailoredResume;
  cover_letters: CoverLetter;
  applications: Application;
  application_answers: ApplicationAnswer;
  job_preferences: JobPreferences;
  notifications: Notification;
  interview_preps: InterviewPrep;
  activities: Activity;
}
export type CollectionName = keyof CollectionMap;

export type NewRecord<T> = Omit<T, "id" | "user_id" | "created_at" | "updated_at"> & { id?: string };

export interface ListOptions<T> {
  where?: Partial<Record<keyof T, string | number | boolean | null>>;
  orderBy?: keyof T & string;
  ascending?: boolean;
  limit?: number;
}

export interface Collection<T> {
  list(opts?: ListOptions<T>): Promise<T[]>;
  get(id: string): Promise<T | null>;
  findOne(where: ListOptions<T>["where"]): Promise<T | null>;
  insert(data: NewRecord<T>): Promise<T>;
  update(id: string, patch: Partial<NewRecord<T>>): Promise<T>;
  remove(id: string): Promise<void>;
  removeWhere(where: ListOptions<T>["where"]): Promise<void>;
}

export interface FileStore {
  put(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  get(path: string): Promise<Uint8Array | null>;
  remove(path: string): Promise<void>;
}

/** A data store already scoped to one authenticated user. */
export interface UserStore {
  userId: string;
  mode: "local" | "supabase";
  collection<K extends CollectionName>(name: K): Collection<CollectionMap[K]>;
  files: FileStore;
}
