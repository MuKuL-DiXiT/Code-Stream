import { Request, Response } from "express";
import { pool } from "../config/db";
import path from "path";
import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
import os from "os";


export const uploadVideo = async (req: Request, res: Response) => {
  console.log("Request user:", req.user);

  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: "Unauthorized: User not found" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No video uploaded" });
    }

    const { title, description } = req.body;
    const user_id = req.user._id;
    const public_id = req.file.filename;
    const videoUrl = req.file.path;
    const thumbnailUrl = null;
    const size = req.file.size;

    if (!title || !description) {
      return res.status(400).json({ message: "Title and description are required" });
    }

    if (!videoUrl) {
      return res.status(400).json({ message: "Video upload failed" });
    }

    const query = `
      INSERT INTO videos (id, user_id, public_id, title, description, video_url, thumbnail_url, size) 
      VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const result = await pool.query(query, [
      user_id,
      public_id,
      title,
      description,
      videoUrl,
      thumbnailUrl,
      size,
    ]);

    console.log("Video uploaded:", result.rows[0]);

    return res.status(201).json({
      message: "Video uploaded successfully",
      video: result.rows[0],
    });
  } catch (error) {
    console.error("Upload error:", error);
    return res.status(500).json({ message: "Server error", error });
  }
};
export const deleteVideo = async (req: Request, res: Response) => {
  try {
    const { public_id } = req.body;

    if (!public_id) {
      return res.status(400).json({ message: "public_id is required" });
    }

    const findQuery = "SELECT * FROM videos WHERE public_id = $1";
    const findResult = await pool.query(findQuery, [public_id]);

    if (findResult.rowCount === 0) {
      return res.status(404).json({ message: "Video not found" });
    }
    const result = await cloudinary.uploader.destroy(public_id, {
      resource_type: "auto",
    });
    // Delete from DB
    const deleteQuery = "DELETE FROM videos WHERE public_id = $1";
    await pool.query(deleteQuery, [public_id]);
    return res.status(200).json({ message: "Video deleted successfully" });
  } catch (error) {
    console.error("Delete error:", error);
    return res.status(500).json({ message: "Server error" });
  }
};



const encode = (videoPath: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const filename = path.basename(videoPath);
    const nameNoExt = filename.replace(path.extname(filename), "");
    const variants = [
      { name: "240p", size: "426x240", bitrate: "400k" },
      { name: "360p", size: "640x360", bitrate: "800k" },
      { name: "720p", size: "1280x720", bitrate: "1500k" },
    ];

    // Use OS temp directory to avoid spaces in path
    const slug = nameNoExt.replace(/[^a-z0-9_-]/gi, "_");
    const tempBase = path.join(os.tmpdir(), `hls_${slug}_${Date.now()}`);
    fs.mkdirSync(tempBase, { recursive: true });

    const baseOutputDir = path.join(
      __dirname,
      "..",
      "public",
      "hls",
      nameNoExt
    );

    const promises = variants.map((v) => {
      const tempOutputDir = path.join(tempBase, v.name);
      fs.mkdirSync(tempOutputDir, { recursive: true });
      
      return new Promise<void>((resolveVariant, rejectVariant) => {
        const ffmpeg = require("fluent-ffmpeg");
        const segmentFilename = path.join(tempOutputDir, "segment%03d.ts");

        console.log(`Starting encoding for ${v.name} -> ${tempOutputDir}`);

        ffmpeg(videoPath)
          .outputOptions([
            "-c:v", "libx264",
            "-c:a", "aac",
            "-strict", "-2",
            "-crf", "20",
            "-preset", "veryfast",
            "-hls_time", "3",
            "-hls_list_size", "0",
            "-vf", `scale=-2:${v.name.replace('p', '')}`,
            "-hls_segment_filename", segmentFilename,
            "-f", "hls"
          ])
          .output(path.join(tempOutputDir, "index.m3u8"))
          .on("end", () => {
            console.log(`Encoding finished for ${v.name}`);
            resolveVariant();
          })
          .on("error", (err: Error) => {
            console.error(`Encoding error for ${v.name}:`, err);
            rejectVariant(err);
          })
          .run();

      });
    });

    Promise.all(promises)
      .then(() => {
        if (fs.existsSync(baseOutputDir)) {
          fs.rmSync(baseOutputDir, { recursive: true, force: true });
        }
        fs.mkdirSync(baseOutputDir, { recursive: true });
        for (const v of variants) {
          const src = path.join(tempBase, v.name);
          const dest = path.join(baseOutputDir, v.name);
          if (fs.existsSync(src)) {
            fs.cpSync(src, dest, { recursive: true });
          }
        }

        const masterPlaylist = [
          "#EXTM3U",
          ...variants.map(
            (v) =>
              `#EXT-X-STREAM-INF:BANDWIDTH=${parseInt(v.bitrate) * 1000},RESOLUTION=${v.size}
${v.name}/index.m3u8`
          ),
        ].join("\n");

        const masterPath = path.join(baseOutputDir, "master.m3u8");
        fs.writeFileSync(masterPath, masterPlaylist);
        try {
          fs.rmSync(tempBase, { recursive: true, force: true });
        } catch (e) {
          console.warn("Failed to cleanup temp dir:", e);
        }

        console.log("Encoding finished:", masterPath);
        resolve(masterPath);
      })
      .catch((err) => {
        try {
          fs.rmSync(tempBase, { recursive: true, force: true });
        } catch (e) {}
        console.error("Encoding error:", err);
        reject(err);
      });
  });
};



export const extractVideo = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: "Video ID is required" });
    }
    const query = "SELECT * FROM videos WHERE id = $1";
    const result = await pool.query(query, [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Video not found" });
    }
    const video = result.rows[0];
    const masterPath = await encode(video.video_url);
    const publicUrl = `/hls/${path.basename(video.video_url, path.extname(video.video_url))}/master.m3u8`;
    return res.json({ message: "Encoding complete", url: publicUrl });
  } catch (error) {
    console.error("Extract error:", error);
    return res.status(500).json({ message: "Server error" });
  }
};
