import { Schema, deleteModel, model, models } from "mongoose";
import { BOARD_FILE_TYPES } from "@/lib/board-file-types";

const fileSchema = new Schema(
  {
    boardId: { type: String, required: true, index: true },
    uploaderId: { type: String, required: true },
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    contentType: { type: String, enum: BOARD_FILE_TYPES },
    status: { type: String, enum: ["pending", "ready"], default: "pending", index: true },
    pageCount: { type: Number },
  },
  { timestamps: true },
);

if (models.UploadedFile && !models.UploadedFile.schema.path("contentType")) deleteModel("UploadedFile");
export const FileModel = models.UploadedFile || model("UploadedFile", fileSchema, "files");
