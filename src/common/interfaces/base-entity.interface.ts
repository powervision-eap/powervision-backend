/**
 * Base entity interface for audit fields
 * All database entities should extend this
 */
export interface IBaseEntity {
  id: string;
  createdAt: Date;
  createdBy: string | null;
  updatedAt: Date;
  updatedBy: string | null;
  deletedAt: Date | null;
}
