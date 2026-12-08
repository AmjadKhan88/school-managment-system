import { NextFunction, Request, Response, Router } from "express";
import multer from "multer";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { ApiError } from "../../utils/ApiError";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { sendXlsx } from "../../utils/excel";
import { ok } from "../../utils/respond";
import { idParam } from "../academics/academics.schema";
import { MAX_BYTES } from "../finance/uploads";
import {
  alumniCreateSchema,
  AlumniCreate,
  alumniListSchema,
  AlumniListQuery,
  alumniUpdateSchema,
  AlumniUpdate,
  certificateSchema,
  CertificateInput,
  certListSchema,
  CertListQuery,
  docListSchema,
  DocListQuery,
  docUploadSchema,
  idCardQuerySchema,
  IdCardQuery,
  photoSchema,
  reasonSchema,
  studentSearchSchema,
} from "./ss.schema";
import {
  addDocument,
  allAlumni,
  createAlumni,
  deleteDocument,
  documentFile,
  getCertificate,
  idCards,
  issueCertificate,
  listAlumni,
  listCertificates,
  listDocuments,
  removeAlumni,
  removePhoto,
  revokeCertificate,
  searchStudents,
  setPhoto,
  updateAlumni,
} from "./ss.service";

/** Mounted at /student-services */
export const studentServicesRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
});
const receiveFile = (req: Request, res: Response, next: NextFunction) =>
  upload.single("file")(req, res, (err: unknown) => {
    if (!err) return next();
    next(
      ApiError.badRequest(
        (err as { code?: string }).code === "LIMIT_FILE_SIZE"
          ? "The file is too large (5 MB maximum)"
          : "The upload failed",
      ),
    );
  });

// =========================== Finding a student ===========================
studentServicesRouter.get(
  "/students/search",
  authorize("students", "VIEW"),
  validate(studentSearchSchema, "query"),
  h(async (req, res) => {
    const q = req.query as {
      q: string;
      status?: "ACTIVE" | "PASSED_OUT";
      candidates?: "alumni";
    };
    ok(res, await searchStudents(q.q, q.status, q.candidates));
  }),
);

// =========================== Photos and ID cards ===========================
studentServicesRouter.post(
  "/students/:id/photo",
  authorize("students", "EDIT"),
  validate(idParam, "params"),
  validate(photoSchema),
  h(async (req, res) => {
    const r = await setPhoto(req.params.id, req.body.dataUrl);
    await writeAudit(req, {
      action: "STUDENT_PHOTO_CHANGED",
      entity: "students",
      entityId: req.params.id,
      newValues: { bytes: r.bytes },
    });
    ok(res, r);
  }),
);
studentServicesRouter.delete(
  "/students/:id/photo",
  authorize("students", "EDIT"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await removePhoto(req.params.id);
    await writeAudit(req, {
      action: "STUDENT_PHOTO_REMOVED",
      entity: "students",
      entityId: r.id,
    });
    ok(res, r);
  }),
);
studentServicesRouter.get(
  "/id-cards",
  authorize("students", "VIEW"),
  validate(idCardQuerySchema, "query"),
  h(async (req, res) =>
    ok(res, await idCards(req.query as unknown as IdCardQuery)),
  ),
);

// =========================== Documents ===========================
studentServicesRouter.get(
  "/documents",
  authorize("students", "VIEW"),
  validate(docListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listDocuments(req.query as unknown as DocListQuery)),
  ),
);
studentServicesRouter.post(
  "/documents",
  authorize("students", "EDIT"),
  receiveFile,
  h(async (req, res) => {
    if (!req.file) throw ApiError.badRequest("Choose a file to upload");
    const body = docUploadSchema.safeParse(req.body);
    if (!body.success)
      throw ApiError.badRequest(
        body.error.issues[0]?.message ??
          "Choose the student and the kind of document",
      );
    const r = await addDocument(
      req.user!.id,
      body.data.studentId,
      body.data.type,
      req.file,
    );
    await writeAudit(req, {
      action: "STUDENT_DOCUMENT_ADDED",
      entity: "students",
      entityId: body.data.studentId,
      newValues: { type: body.data.type, fileName: r.fileName },
    });
    ok(res, r, 201);
  }),
);
studentServicesRouter.get(
  "/documents/:id/download",
  authorize("students", "VIEW"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const f = await documentFile(req.params.id);
    await writeAudit(req, {
      action: "STUDENT_DOCUMENT_DOWNLOADED",
      entity: "students",
      entityId: f.studentId,
      newValues: { fileName: f.name },
    });
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.download(f.path, f.name);
  }),
);
studentServicesRouter.delete(
  "/documents/:id",
  authorize("students", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await deleteDocument(req.params.id);
    await writeAudit(req, {
      action: "STUDENT_DOCUMENT_DELETED",
      entity: "students",
      entityId: r.studentId,
      newValues: { fileName: r.fileName },
    });
    ok(res, { id: r.id });
  }),
);

// =========================== Certificates ===========================
studentServicesRouter.get(
  "/certificates",
  authorize("certificates", "VIEW"),
  validate(certListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listCertificates(req.query as unknown as CertListQuery)),
  ),
);
studentServicesRouter.get(
  "/certificates/:id",
  authorize("certificates", "VIEW"),
  validate(idParam, "params"),
  h(async (req, res) => ok(res, await getCertificate(req.params.id))),
);
studentServicesRouter.post(
  "/certificates",
  authorize("certificates", "CREATE"),
  validate(certificateSchema),
  h(async (req, res) => {
    const r = await issueCertificate(
      req.user!.schoolId,
      req.user!.id,
      req.body as CertificateInput,
    );
    await writeAudit(req, {
      action: "CERTIFICATE_ISSUED",
      entity: "certificates",
      entityId: r.id,
      newValues: {
        certificateNo: r.certificateNo,
        type: req.body.type,
        studentId: req.body.studentId,
      },
    });
    ok(res, r, 201);
  }),
);
studentServicesRouter.post(
  "/certificates/:id/revoke",
  authorize("certificates", "APPROVE"),
  validate(idParam, "params"),
  validate(reasonSchema),
  h(async (req, res) => {
    const r = await revokeCertificate(req.params.id, req.body.reason);
    await writeAudit(req, {
      action: "CERTIFICATE_REVOKED",
      entity: "certificates",
      entityId: r.id,
      newValues: { reason: req.body.reason },
    });
    ok(res, r);
  }),
);

// =========================== Alumni ===========================
studentServicesRouter.get(
  "/alumni",
  authorize("alumni", "VIEW"),
  validate(alumniListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listAlumni(req.query as unknown as AlumniListQuery)),
  ),
);
studentServicesRouter.get(
  "/alumni/export",
  authorize("alumni", "EXPORT"),
  validate(alumniListSchema, "query"),
  h(async (req, res) => {
    const q = req.query as unknown as AlumniListQuery;
    const rows = await allAlumni(q);
    await writeAudit(req, {
      action: "REPORT_EXPORTED",
      entity: "alumni",
      newValues: { rows: rows.length },
    });
    await sendXlsx(
      res,
      `alumni-${new Date().toISOString().slice(0, 10)}`,
      "Alumni",
      [
        { header: "Graduation year", key: "year", width: 15 },
        { header: "Name", key: "name", width: 26 },
        { header: "Admission no", key: "adm", width: 16 },
        { header: "Father", key: "father", width: 24 },
        { header: "Last class", key: "cls", width: 12 },
        { header: "Occupation", key: "occ", width: 22 },
        { header: "Organisation", key: "org", width: 26 },
        { header: "City", key: "city", width: 16 },
        { header: "Phone", key: "phone", width: 16 },
        { header: "Email", key: "email", width: 26 },
        { header: "May be contacted", key: "contact", width: 16 },
      ],
      rows.map((a) => ({
        year: a.graduationYear,
        name: a.name,
        adm: a.admissionNo,
        father: a.fatherName,
        cls: a.lastClass ?? "",
        occ: a.occupation ?? "",
        org: a.organization ?? "",
        city: a.city ?? "",
        phone: a.phone ?? "",
        email: a.email ?? "",
        contact: a.canContact ? "Yes" : "No",
      })),
    );
  }),
);
studentServicesRouter.post(
  "/alumni",
  authorize("alumni", "CREATE"),
  validate(alumniCreateSchema),
  h(async (req, res) => {
    const r = await createAlumni(req.user!.id, req.body as AlumniCreate);
    await writeAudit(req, {
      action: "ALUMNUS_ADDED",
      entity: "alumni",
      entityId: r.id,
      newValues: {
        studentId: req.body.studentId,
        graduationYear: req.body.graduationYear,
      },
    });
    ok(res, r, 201);
  }),
);
studentServicesRouter.put(
  "/alumni/:id",
  authorize("alumni", "EDIT"),
  validate(idParam, "params"),
  validate(alumniUpdateSchema),
  h(async (req, res) => {
    const r = await updateAlumni(req.params.id, req.body as AlumniUpdate);
    await writeAudit(req, {
      action: "ALUMNUS_UPDATED",
      entity: "alumni",
      entityId: r.id,
    });
    ok(res, r);
  }),
);
studentServicesRouter.delete(
  "/alumni/:id",
  authorize("alumni", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await removeAlumni(req.params.id);
    await writeAudit(req, {
      action: "ALUMNUS_REMOVED",
      entity: "alumni",
      entityId: r.id,
      newValues: { name: r.name },
    });
    ok(res, r);
  }),
);
