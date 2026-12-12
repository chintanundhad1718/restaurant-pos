import type { Permission } from "@/types/backoffice";
import type { StaffRole } from "@/types/restaurant";
import { apiRequest } from "./api-client";

/** The logged in staff member, as GET /api/me returns it. */
export interface ApiUser {
  id: number;
  staff_code: string;
  name: string;
  initials: string;
  email: string;
  role: StaffRole;
  role_label: string;
  phone: string | null;
  branch: { id: number; code: string; name: string; city: string } | null;
  permissions: Permission[];
  /** Owner only, where the server allows it: Settings shows the sample data reset. */
  can_reset_sample_data?: boolean;
}

/** One tile on the "switch user" screen. */
export interface PinStaff {
  id: number;
  staff_code: string;
  name: string;
  initials: string;
  role: StaffRole;
  role_label: string;
  has_pin: boolean;
}

export const authService = {
  login(email: string, password: string): Promise<ApiUser> {
    return apiRequest<ApiUser>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  switchWithPin(staffCode: string, pin: string): Promise<ApiUser> {
    return apiRequest<ApiUser>("/api/auth/pin", {
      method: "POST",
      body: JSON.stringify({ staff_code: staffCode, pin }),
    });
  },

  staff(): Promise<PinStaff[]> {
    return apiRequest<PinStaff[]>("/api/auth/staff");
  },

  logout(): Promise<void> {
    return apiRequest<void>("/api/auth/logout", { method: "POST" });
  },

  /** Who is logged in. A 401 here just means "nobody", so it does not trigger the logout handler. */
  me(): Promise<ApiUser> {
    return apiRequest<ApiUser>("/api/me", { quiet401: true });
  },

  /** The logged in staff member changes their own password. Other devices are logged out. */
  changeMyPassword(currentPassword: string, password: string): Promise<{ message: string }> {
    return apiRequest("/api/me/password", {
      method: "PUT",
      body: JSON.stringify({ current_password: currentPassword, password, password_confirmation: password }),
    });
  },

  /** Owner (anyone else) or manager (anyone else except owners) sets a staff member's password. */
  changeStaffPassword(staffCode: string, password: string): Promise<{ message: string }> {
    return apiRequest(`/api/employees/${encodeURIComponent(staffCode)}/password`, {
      method: "PUT",
      body: JSON.stringify({ password, password_confirmation: password }),
    });
  },

  /** Emails a reset link. The answer is the same whether or not the email exists. */
  forgotPassword(email: string): Promise<{ message: string }> {
    return apiRequest("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
  },

  /** Sets a new password with the token from the reset email. */
  resetPassword(token: string, email: string, password: string): Promise<{ message: string }> {
    return apiRequest("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, email, password, password_confirmation: password }),
    });
  },
};
