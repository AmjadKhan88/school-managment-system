import type { AppSettings } from "@/lib/appSettings";

export interface SessionInfo {
  id: string;
  name: string;
  isActive?: boolean;
}
export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  school: {
    id: string;
    name: string;
    logoUrl: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
  };
  settings: AppSettings;
  roles: { slug: string; name: string }[];
  permissions: string[]; // "module:ACTION"
  activeSession: SessionInfo | null;
  sessions: SessionInfo[];
  isDemo: boolean;
  mustChangePassword: boolean;
}
