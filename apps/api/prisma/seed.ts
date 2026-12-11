import bcrypt from "bcryptjs";
import { PermissionAction } from "@prisma/client";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import {
  DEFAULT_ROLES,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
} from "../src/config/permissions";

async function main() {
  // 1. Permission catalogue
  for (const module of PERMISSION_MODULES)
    for (const action of PERMISSION_ACTIONS)
      await prisma.permission.upsert({
        where: {
          module_action: { module, action: action as PermissionAction },
        },
        update: {},
        create: { module, action: action as PermissionAction },
      });
  const allPerms = await prisma.permission.findMany();

  // 2. School + main branch + active session
  const school = await prisma.school.upsert({
    where: { code: "MAIN" },
    update: {},
    create: { name: env.SEED_SCHOOL_NAME, code: "MAIN" },
  });
  await prisma.branch.upsert({
    where: { schoolId_code: { schoolId: school.id, code: "MAIN" } },
    update: {},
    create: {
      schoolId: school.id,
      code: "MAIN",
      name: "Main Campus",
      isMain: true,
    },
  });
  const y = new Date().getFullYear();
  const sessionName = `${y}-${String(y + 1).slice(2)}`;
  await prisma.academicSession.upsert({
    where: { schoolId_name: { schoolId: school.id, name: sessionName } },
    update: {},
    create: {
      schoolId: school.id,
      name: sessionName,
      startDate: new Date(`${y}-04-01`),
      endDate: new Date(`${y + 1}-03-31`),
      isActive: true,
    },
  });

  // 2b. Default fee categories
  const feeCategories: [string, string, "MONTHLY" | "ONE_TIME" | "YEARLY"][] = [
    ["Admission Fee", "ADM", "ONE_TIME"],
    ["Monthly Tuition Fee", "TUI", "MONTHLY"],
    ["Annual Charges", "ANN", "YEARLY"],
    ["Examination Fee", "EXM", "YEARLY"],
    ["Registration Fee", "REG", "ONE_TIME"],
    ["Computer Fee", "CMP", "MONTHLY"],
    ["Library Fee", "LIB", "YEARLY"],
    ["Laboratory Fee", "LAB", "YEARLY"],
    ["Transport Fee", "TRN", "MONTHLY"],
    ["Miscellaneous Fee", "MSC", "ONE_TIME"],
  ];
  for (const [i, [name, code, frequency]] of feeCategories.entries()) {
    await prisma.feeCategory.upsert({
      where: { code },
      update: {},
      create: { name, code, frequency, sortOrder: i + 1 },
    });
  }

  // 2c. Default expense categories
  const expenseCategories = [
    "Electricity",
    "Gas",
    "Water",
    "Rent",
    "Salaries",
    "Stationery",
    "Maintenance",
    "Internet",
    "Transport",
    "Other expenses",
  ];
  for (const [i, name] of expenseCategories.entries()) {
    await (prisma as any).expenseCategory.upsert({
      where: { name },
      update: {},
      create: { name, sortOrder: i + 1 },
    });
  }

  // 3. Default roles + grants
  // Existing roles keep the permissions edited in the app. Only new roles get the defaults,
  // and the two admin roles always get every permission. Set SEED_RESET_ROLES=true to force the defaults.
  // The demo role is always kept VIEW-only, even if someone edits it in the app.
  const resetRoles = process.env.SEED_RESET_ROLES === "true";
  for (const r of DEFAULT_ROLES) {
    const existing = await prisma.role.findUnique({
      where: { schoolId_slug: { schoolId: school.id, slug: r.slug } },
      select: { id: true },
    });
    const role = await prisma.role.upsert({
      where: { schoolId_slug: { schoolId: school.id, slug: r.slug } },
      update: {},
      create: {
        schoolId: school.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        isSystem: true,
      },
    });
    const keepReadOnlyDemo = r.slug === "demo";
    if (existing && r.grants !== "*" && !resetRoles && !keepReadOnlyDemo)
      continue;
    const wanted =
      r.grants === "*"
        ? allPerms
        : allPerms.filter((p) =>
            (r.grants as any)[p.module]?.includes(p.action),
          );
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: wanted.map((p) => ({ roleId: role.id, permissionId: p.id })),
    });
  }

  // 4. First super admin
  const superRole = await prisma.role.findUniqueOrThrow({
    where: { schoolId_slug: { schoolId: school.id, slug: "super-admin" } },
  });
  const admin = await prisma.user.upsert({
    where: { email: env.SEED_ADMIN_EMAIL },
    update: {},
    create: {
      schoolId: school.id,
      email: env.SEED_ADMIN_EMAIL,
      fullName: "Super Administrator",
      passwordHash: await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12),
      mustChangePassword: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: superRole.id } },
    update: {},
    create: { userId: admin.id, roleId: superRole.id },
  });

  // 5. Read-only demo account. Every authenticated write is rejected by middleware.
  const demoRole = await prisma.role.findUniqueOrThrow({
    where: { schoolId_slug: { schoolId: school.id, slug: "demo" } },
  });
  const demoPasswordHash = await bcrypt.hash(env.SEED_DEMO_PASSWORD, 12);
  const demo = await prisma.user.upsert({
    where: { email: env.SEED_DEMO_EMAIL },
    update: {
      fullName: "Demo Administrator",
      passwordHash: demoPasswordHash,
      isActive: true,
      isDemo: true,
      mustChangePassword: false,
    },
    create: {
      schoolId: school.id,
      email: env.SEED_DEMO_EMAIL,
      fullName: "Demo Administrator",
      passwordHash: demoPasswordHash,
      isDemo: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: demo.id, roleId: demoRole.id } },
    update: {},
    create: { userId: demo.id, roleId: demoRole.id },
  });

  console.log(`Seed complete. Sign in with ${env.SEED_ADMIN_EMAIL}`);
  console.log(`Read-only demo ready: ${env.SEED_DEMO_EMAIL}`);
}

async function seedGradingScale() {
  // 2d. Default grading scale (editable later in the app)
  if ((await prisma.gradingScale.count()) === 0) {
    const bands: [string, number, number, string][] = [
      ["A+", 90, 4.0, "Outstanding"],
      ["A", 80, 3.7, "Excellent"],
      ["B", 70, 3.0, "Very good"],
      ["C", 60, 2.0, "Good"],
      ["D", 50, 1.0, "Satisfactory"],
      ["E", 40, 0.5, "Needs improvement"],
      ["F", 0, 0.0, "Fail"],
    ];
    await prisma.gradingScale.create({
      data: {
        name: "Standard",
        isDefault: true,
        bands: {
          create: bands.map(([grade, minPercent, gradePoint, remark]) => ({
            grade,
            minPercent,
            gradePoint,
            remark,
          })),
        },
      },
    });
  }

  // 2e. Default designations and departments (editable in the app)
  const designations: [string, boolean][] = [
    ["Principal", false],
    ["Vice Principal", false],
    ["Senior Teacher", true],
    ["Teacher", true],
    ["Accountant", false],
    ["Clerk", false],
    ["Librarian", false],
    ["Driver", false],
    ["Security Guard", false],
    ["Support Staff", false],
  ];
  for (const [i, [name, isTeaching]] of designations.entries()) {
    await prisma.designation.upsert({
      where: { name },
      update: {},
      create: { name, isTeaching, sortOrder: i + 1 },
    });
  }
  for (const [i, name] of [
    "Administration",
    "Academics",
    "Accounts",
    "Library",
    "Transport",
    "Support",
  ].entries()) {
    await prisma.department.upsert({
      where: { name },
      update: {},
      create: { name, sortOrder: i + 1 },
    });
  }

  // 2f. Starter salary components (editable in the app)
  const components: [string, "ALLOWANCE" | "DEDUCTION", boolean][] = [
    ["House Rent", "ALLOWANCE", true],
    ["Medical Allowance", "ALLOWANCE", false],
    ["Transport Allowance", "ALLOWANCE", false],
    ["Provident Fund", "DEDUCTION", true],
    ["Income Tax", "DEDUCTION", false],
  ];
  for (const [i, [name, type, isPercent]] of components.entries()) {
    await prisma.salaryComponent.upsert({
      where: { name },
      update: {},
      create: { name, type, isPercent, sortOrder: i + 1 },
    });
  }

  // 2g. Starter book categories (editable in the app)
  for (const [i, name] of [
    "Fiction",
    "Non-fiction",
    "Science",
    "Mathematics",
    "Textbooks",
    "Reference",
    "Urdu literature",
    "Islamic studies",
    "Children's books",
  ].entries()) {
    await prisma.bookCategory.upsert({
      where: { name },
      update: {},
      create: { name, sortOrder: i + 1 },
    });
  }

  // 2h. Starter message templates (editable in the app)
  const templates: [string, string][] = [
    [
      "Fee reminder",
      "Dear {parent_name},\n\nThis is a reminder that {student_name} has outstanding school fees of {amount} for {fee_month}.\n\nPlease contact the school office for assistance.\n\nThank you.",
    ],
    [
      "Absence notice",
      "Dear {parent_name},\n\n{student_name} was absent from school today. Please contact the school office if this is unexpected.\n\nThank you.",
    ],
    [
      "General notice",
      "Dear {parent_name},\n\n{school_name} would like to inform you about the following:\n\n[write your message here]\n\nThank you.",
    ],
    [
      "Staff notice",
      "Dear {staff_name},\n\n[write your message here]\n\n{school_name}",
    ],
  ];
  for (const [name, body] of templates) {
    await prisma.messageTemplate.upsert({
      where: { name },
      update: {},
      create: { name, body },
    });
  }

  // 2i. Starter inventory categories (editable in the app)
  for (const [i, name] of [
    "Stationery",
    "Cleaning supplies",
    "Sports equipment",
    "Laboratory",
    "Furniture",
    "Electronics",
    "Uniforms",
    "First aid",
  ].entries()) {
    await prisma.inventoryCategory.upsert({
      where: { name },
      update: {},
      create: { name, sortOrder: i + 1 },
    });
  }
}

main()
  .then(() => seedGradingScale())
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
