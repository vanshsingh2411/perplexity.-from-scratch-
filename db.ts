import { PrismaClient } from "./generated/prisma/client" ;

import { PrismaPg } from "@prisma/adapter-pg" ;

const adapter = new PrismaPg({

  connectionString : process.env.DATABASE_URL!

})

export const prisma = new PrismaClient({

   adapter

})

// This is your Prisma schema file,

// learn more about it in the docs: https://pris.ly/d/prisma-schema

// Get a free hosted Postgres database in seconds: `npx create-db`