export class ErreurApi extends Error {
  constructor(readonly statut: 400 | 401 | 403 | 404 | 409 | 429, readonly code: string, message: string) {
    super(message);
  }
}
