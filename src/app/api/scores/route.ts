import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

const submitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Le pseudo est requis')
    .max(16, '16 caractères maximum')
    .transform((v) => v.toUpperCase()),
  score: z.number().int().min(0).max(10_000_000),
  wave: z.number().int().min(1).max(10_000),
})

export async function GET() {
  try {
    const topScores = await db.score.findMany({
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take: 10,
    })
    return NextResponse.json({ scores: topScores })
  } catch (error) {
    console.error('GET /api/scores erreur :', error)
    return NextResponse.json(
      { error: 'Impossible de charger le tableau des scores' },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = submitSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données de score invalides' },
        { status: 400 },
      )
    }

    const { name, score, wave } = parsed.data

    const created = await db.score.create({ data: { name, score, wave } })

    const betterCount = await db.score.count({
      where: { score: { gt: score } },
    })
    const rank = betterCount + 1

    const topScores = await db.score.findMany({
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take: 10,
    })

    return NextResponse.json({ created, rank, scores: topScores })
  } catch (error) {
    console.error('POST /api/scores erreur :', error)
    return NextResponse.json(
      { error: "Impossible d'enregistrer le score" },
      { status: 500 },
    )
  }
}
