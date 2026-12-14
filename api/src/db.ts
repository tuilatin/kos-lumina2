import './config';
import { PrismaClient } from '@prisma/client';

// Singleton PrismaClient — shared across all route files
const prisma = new PrismaClient();

export default prisma;
