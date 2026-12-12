import type { StaffMember } from "@/types/restaurant";

// Sample data only.

export const waiters: StaffMember[] = [
  { id: "stf_201", name: "Rahul Verma", initials: "RV", role: "waiter", email: "rahul.v@saffrontable.example" },
  { id: "stf_202", name: "Anjali Rao", initials: "AR", role: "waiter", email: "anjali.r@saffrontable.example" },
  { id: "stf_203", name: "Vikram Singh", initials: "VS", role: "waiter", email: "vikram.s@saffrontable.example" },
  { id: "stf_204", name: "Sneha Iyer", initials: "SI", role: "waiter", email: "sneha.i@saffrontable.example" },
];

export const waitersById: Record<string, StaffMember> = Object.fromEntries(waiters.map((w) => [w.id, w]));
