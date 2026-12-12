declare global {
  namespace Express {
    interface Request {
      userId: string;
      userEmail?: string | null;
      userToken?: string;
      isOwner: boolean;
      requestId?: string;
    }
  }
}

export {};
