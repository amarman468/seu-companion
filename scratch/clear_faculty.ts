import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const c = await prisma.facultyReview.count()
  console.log(`Reviews in DB: ${c}`)
  if (c === 0) {
    console.log("No reviews found. Safe to delete all faculty.")
    await prisma.faculty.deleteMany()
    console.log("Deleted all faculty records.")
  } else {
    console.log("Reviews found! DO NOT DELETE.")
  }
}
main().finally(() => prisma.$disconnect())
