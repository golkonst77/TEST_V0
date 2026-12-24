import { fromPublicFeed, publicReview } from "@/lib/review-fields"
import { NextRequest } from "next/server"
import { spawn } from "child_process"
import path from "path"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  console.log('🔍 Начинаю загрузку отзывов с Яндекс.Карт через Python-парсер...')
  
  // const companyId = 180493814174 // ID компании ПростоБюро
  const htmlPath = path.join(process.cwd(), 'public', 'Просто Бюро — Яндекс Карты.html')
  
  try {
    // Запускаем Python-скрипт
    const scriptPath = path.join(process.cwd(), 'scripts', 'yandex_parser.py')

    const pythonProcess = spawn('python', ['-X', 'utf8', scriptPath, htmlPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { 
        ...process.env, 
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        PYTHONLEGACYWINDOWSSTDIO: 'utf-8'
      }
    })
    
    let stdoutBuffers: Buffer[] = []
    
    pythonProcess.stdout.on('data', (data) => {
      stdoutBuffers.push(Buffer.isBuffer(data) ? data : Buffer.from(data))
    })
    
    pythonProcess.stderr.resume()
    
    // Ждем завершения
    return new Promise<Response>((resolve) => {
      pythonProcess.on('close', (code) => {
        const stdoutBuffer = Buffer.concat(stdoutBuffers)
        // Принудительно декодируем как UTF-8
        const stdout = stdoutBuffer.toString('utf8')

        // Логируем сырые данные
        console.log('🐍 [RAW BUFFER]')
        console.log('🐍 [AS STRING]')
        
        if (code !== 0) {
          console.error("[app/api/yandex-reviews] Operation failed")
          resolve(Response.json({
            reviews: [],
            source: "yandex-maps-python",
            error: "Python script failed",
            totalPages: 0
          }, {
            headers: {
              'Content-Type': 'application/json; charset=utf-8'
            }
          }))
          return
        }
        
        try {
          // Ищем JSON в выводе
          const jsonMatch = stdout.match(/\{[\s\S]*\}/)
          if (!jsonMatch) {
            console.error('❌ Не найден JSON в выводе Python-скрипта')
            resolve(Response.json({
              reviews: [],
              source: "yandex-maps-python",
              error: "No JSON found in Python output",
              totalPages: 0
            }, {
              headers: {
                'Content-Type': 'application/json; charset=utf-8'
              }
            }))
            return
          }
          
          const result = JSON.parse(jsonMatch[0])

          if (result.success) {
            const reviews = (Array.isArray(result.reviews) ? result.reviews : [])
              .filter(fromPublicFeed).map((row: Record<string, unknown>) => publicReview({
                ...row, name: row.author || row.name, created_at: row.date, source: "yandex-maps",
              }))
            resolve(Response.json({
              reviews,
              source: "yandex-maps-python",
              company_info: {
                name: typeof result.company_info?.name === "string" ? result.company_info.name : undefined,
                rating: Number(result.company_info?.rating) || 5,
              },
              totalPages: Math.ceil(reviews.length / 10)
            }, {
              headers: {
                'Content-Type': 'application/json; charset=utf-8'
              }
            }))
          } else {
            console.error("[app/api/yandex-reviews] Operation failed")
            resolve(Response.json({
              reviews: [],
              source: "yandex-maps-python",
              error: "Operation failed",
              totalPages: 0
            }, {
              headers: {
                'Content-Type': 'application/json; charset=utf-8'
              }
            }))
          }
          
        } catch (parseError) {
          console.error("[app/api/yandex-reviews] Operation failed")
          console.error("[app/api/yandex-reviews] Operation failed")
          resolve(Response.json({
            reviews: [],
            source: "yandex-maps-python",
            error: "Failed to parse Python output",
            totalPages: 0
          }, {
            headers: {
              'Content-Type': 'application/json; charset=utf-8'
            }
          }))
        }
      })
    })
    
  } catch (error) {
    console.error("[app/api/yandex-reviews] Operation failed")
    return Response.json({
      reviews: [],
      source: "yandex-maps-python",
      error: "Operation failed",
      totalPages: 0
    }, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      }
    })
  }
} 