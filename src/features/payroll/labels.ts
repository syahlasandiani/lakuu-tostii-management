import type { EmployeeType } from "@/generated/prisma/enums";

export const employeeTypeLabel: Record<EmployeeType, string> = {
  permanent: "Tetap",
  intern: "Magang",
};
