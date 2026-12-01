import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api, apiMessage } from "@/lib/api";
import type { AppSettings } from "@/lib/appSettings";
import { useAuth } from "@/store/auth";

export interface SchoolProfile {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoUrl: string | null;
  registrationNo: string;
  principalName: string;
  tagline: string;
}

/** Puts the saved values into the signed-in session, so the menu, printouts and formats change at once. */
export function applyProfile(p: SchoolProfile) {
  const { accessToken, user, setAuth } = useAuth.getState();
  if (!accessToken || !user) return;
  setAuth(accessToken, {
    ...user,
    school: {
      ...user.school,
      name: p.name,
      logoUrl: p.logoUrl,
      address: p.address,
      phone: p.phone,
      email: p.email,
      website: p.website,
    },
    settings: {
      ...user.settings,
      registrationNo: p.registrationNo,
      principalName: p.principalName,
      tagline: p.tagline,
    },
  });
}
export function applySettings(s: AppSettings) {
  const { accessToken, user, setAuth } = useAuth.getState();
  if (accessToken && user)
    setAuth(accessToken, { ...user, settings: { ...user.settings, ...s } });
}

export const useSettings = () =>
  useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () =>
      (await api.get<{ data: AppSettings }>("/settings")).data.data,
  });

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<AppSettings>) =>
      (await api.put<{ data: AppSettings }>("/settings", patch)).data.data,
    onSuccess: (s) => {
      applySettings(s);
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
      toast.success("Settings saved");
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
}
