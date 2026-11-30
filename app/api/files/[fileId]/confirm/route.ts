import { assertBoardMember } from "@/lib/db/access";
import { connectDb } from "@/lib/db";
import { FileModel } from "@/lib/models/file";
import { getUserId, jsonError } from "@/lib/files";
import { PDF_CONTENT_TYPE } from "@/lib/pdf-constants";
import { boardFileLimit, matchesBoardFileHeader, type BoardFileType } from "@/lib/board-file-types";
import { deleteObject, headObject, readFirstBytes } from "@/lib/r2";

export async function POST(request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  try {
    const { fileId } = await params;
    const userId = await getUserId(request);
    if (!userId) return jsonError(401, "Sign in to upload files.");

    await connectDb();
    const file = await FileModel.findById(fileId).catch(() => null);
    if (!file || file.uploaderId !== userId) return jsonError(404, "File not found.");

    try {
      await assertBoardMember(userId, file.boardId);
    } catch {
      return jsonError(403, "You don't have access to this board.");
    }
    if (file.status === "ready") return Response.json({ fileId });

    const reject = async (message: string) => {
      await deleteObject(file.key);
      await FileModel.deleteOne({ _id: file._id });
      return jsonError(400, message);
    };

    let size: number;
    try {
      ({ size } = await headObject(file.key));
    } catch {
      return jsonError(400, "The upload didn't arrive. Please try again.");
    }
    const type: BoardFileType = file.contentType ?? PDF_CONTENT_TYPE;
    if (!size || size > boardFileLimit(type)) return reject("That file exceeds the upload size limit or is empty.");
    if (!matchesBoardFileHeader(type, await readFirstBytes(file.key, 12))) {
      return reject("The file contents don’t match the selected file type.");
    }

    file.status = "ready";
    file.sizeBytes = size;
    await file.save();
    return Response.json({ fileId });
  } catch (error) {
    console.error("[files] confirm failed:", error);
    return jsonError(500, "Couldn't finish the upload. Try again in a moment.");
  }
}
