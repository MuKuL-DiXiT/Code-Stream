declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name?: string;
        google_id?: string;
      };
      file?: Multer.File;
      files?: Multer.File[];
    }
  }
}

export {};