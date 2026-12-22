'use client'

import { adminFetch } from "@/lib/admin-fetch"
import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Upload, Play, Trash2, Star, CheckCircle, XCircle } from 'lucide-react'
import { useToast } from "@/hooks/use-toast"

interface VideoReview {
  id: number
  name: string
  company?: string
  rating: number
  text: string
  video_url: string
  is_published: boolean
  created_at: string
}

export default function VideoReviewsAdmin() {
  const [reviews, setReviews] = useState<VideoReview[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    rating: 5,
    text: '',
    video_url: ''
  })
  const [error, setError] = useState('')
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string>("")
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string>("")
  const { toast } = useToast()

  useEffect(() => {
    fetchReviews()
  }, [])

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    }
  }, [localPreviewUrl])

  const isAllowedVideoFile = (file: File) => {
    const name = (file.name || "").toLowerCase()
    const ext = name.includes(".") ? name.split(".").pop() : ""
    const allowedExt = ["mp4", "webm", "mov"]

    if (file.type === "video/mp4" || file.type === "video/webm" || file.type === "video/quicktime") return true
    if (file.type === "" || file.type === "application/octet-stream") {
      return ext ? allowedExt.includes(ext) : false
    }
    return false
  }

  const fetchReviews = async () => {
    try {
      const response = await adminFetch('/api/admin/video-reviews')
      if (response.ok) {
        const data = await response.json()
        setReviews(data.reviews || [])
      }
    } catch (err) {
      console.error('Ошибка загрузки видеоотзывов:')
    } finally {
      setLoading(false)
    }
  }

  const handleVideoUpload = async (file: File) => {
    try {
      setUploading(true)
      setError('')

      console.log("VIDEO FILE", file.name, file.type, file.size)

      if (!isAllowedVideoFile(file)) {
        throw new Error("Видео в поддерживаемом формате и MIME-типе не найдено")
      }
      
      const uploadData = new FormData()
      uploadData.append('video', file)
      console.log("VIDEO FORMDATA HAS FILE", uploadData.get("video"))
      
      const response = await adminFetch('/api/upload/video', {
        method: 'POST',
        body: uploadData,
      })
      
      const result = await response.json()
      
      if (!response.ok) {
        throw new Error(result.error || 'Ошибка загрузки видео')
      }
      
      const videoUrl = result?.url || result?.videoUrl
      if (!videoUrl || typeof videoUrl !== "string") {
        throw new Error("Сервер не вернул URL видео")
      }
      console.log("UPLOAD RESULT URL", videoUrl)

      // Проверяем доступность серверного URL перед тем, как подменять preview
      let ok = false
      try {
        const headRes = await fetch(videoUrl, { method: "HEAD", cache: "no-store" })
        console.log("VIDEO URL CHECK", "HEAD", headRes.status)
        ok = headRes.ok
        if (!ok) {
          const getRes = await fetch(videoUrl, { method: "GET", cache: "no-store" })
          console.log("VIDEO URL CHECK", "GET", getRes.status)
          ok = getRes.ok
        }
      } catch (e) {
        console.log("VIDEO URL CHECK", "ERROR", e)
        ok = false
      }

      if (ok) {
        setUploadedVideoUrl(videoUrl)
        setFormData(prev => ({ ...prev, video_url: videoUrl }))
        console.log("SERVER VIDEO URL", videoUrl)
      } else {
        toast({
          title: "Видео выбрано",
          description: "Серверная ссылка пока недоступна",
          variant: "destructive",
        })
      }
      toast({ title: "Видео загружено", description: "Файл успешно загружен" })
      
    } catch (error) {
      console.error('Ошибка загрузки видео:')
      const message = error instanceof Error ? error.message : 'Не удалось загрузить видео'
      setError(message)
      setUploadedVideoUrl("")
      setFormData(prev => ({ ...prev, video_url: "" }))
      toast({ title: "Ошибка загрузки видео", description: message, variant: "destructive" })
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.name || !formData.text || !uploadedVideoUrl) {
      setError('Заполните все обязательные поля')
      toast({
        title: "Ошибка сохранения",
        description: "Сначала загрузите видео и дождитесь доступной серверной ссылки",
        variant: "destructive",
      })
      return
    }
    
    try {
      const payload = { ...formData, video_url: uploadedVideoUrl }
      const response = await adminFetch('/api/admin/video-reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      
      if (response.ok) {
        setFormData({
          name: '',
          company: '',
          rating: 5,
          text: '',
          video_url: ''
        })
        setUploadedVideoUrl("")
        if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
        setLocalPreviewUrl("")
        setError('')
        toast({ title: "Видеоотзыв сохранён" })
        fetchReviews()
      } else {
        const error = await response.json()
        const msg = error.error || 'Ошибка сохранения отзыва'
        setError(msg)
        toast({ title: "Ошибка сохранения", description: msg, variant: "destructive" })
      }
    } catch (err) {
      setError('Ошибка сохранения отзыва')
      toast({ title: "Ошибка сохранения", description: "Ошибка соединения с сервером", variant: "destructive" })
    }
  }

  const togglePublish = async (id: number, is_published: boolean) => {
    try {
      const response = await adminFetch(`/api/admin/video-reviews/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_published: !is_published }),
      })
      
      if (response.ok) {
        fetchReviews()
      }
    } catch (err) {
      console.error('Ошибка обновления статуса:')
    }
  }

  const deleteReview = async (id: number) => {
    if (!confirm('Удалить этот видеоотзыв?')) return
    
    try {
      const response = await adminFetch(`/api/admin/video-reviews/${id}`, {
        method: 'DELETE',
      })
      
      if (response.ok) {
        fetchReviews()
      }
    } catch (err) {
      console.error('Ошибка удаления:')
    }
  }

  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }, (_, i) => (
      <Star
        key={i}
        className={`w-4 h-4 ${
          i < rating ? 'text-yellow-400 fill-current' : 'text-gray-300'
        }`}
      />
    ))
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">Управление видеоотзывами</h1>
      
      {/* Форма добавления нового отзыва */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Добавить новый видеоотзыв</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Имя клиента *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <Label htmlFor="company">Компания</Label>
                <Input
                  id="company"
                  value={formData.company}
                  onChange={(e) => setFormData(prev => ({ ...prev, company: e.target.value }))}
                />
              </div>
            </div>
            
            <div>
              <Label htmlFor="rating">Рейтинг</Label>
              <select
                id="rating"
                value={formData.rating}
                onChange={(e) => setFormData(prev => ({ ...prev, rating: parseInt(e.target.value) }))}
                className="w-full p-2 border border-gray-300 rounded-md"
              >
                <option value={5}>5 звезд</option>
                <option value={4}>4 звезды</option>
                <option value={3}>3 звезды</option>
                <option value={2}>2 звезды</option>
                <option value={1}>1 звезда</option>
              </select>
            </div>
            
            <div>
              <Label htmlFor="text">Текст отзыва *</Label>
              <Textarea
                id="text"
                value={formData.text}
                onChange={(e) => setFormData(prev => ({ ...prev, text: e.target.value }))}
                rows={4}
                required
              />
            </div>
            
            <div>
              <Label>Видео *</Label>
              <div className="mt-2">
                {localPreviewUrl || uploadedVideoUrl ? (
                  <div className="space-y-2">
                    {console.log("LOCAL PREVIEW URL", localPreviewUrl)}
                    {console.log("SERVER VIDEO URL", uploadedVideoUrl)}
                    <video 
                      src={localPreviewUrl || uploadedVideoUrl} 
                      controls 
                      className="w-full max-w-md h-48 object-cover rounded-lg"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFormData(prev => ({ ...prev, video_url: '' }))
                        setUploadedVideoUrl("")
                        if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
                        setLocalPreviewUrl("")
                      }}
                    >
                      Удалить видео
                    </Button>
                  </div>
                ) : (
                  <label className={`inline-flex items-center px-4 py-2 rounded-lg cursor-pointer transition-colors ${
                    uploading 
                      ? 'bg-gray-400 cursor-not-allowed' 
                      : 'bg-blue-600 hover:bg-blue-700'
                  } text-white`}>
                    {uploading ? (
                      <>
                        <div className="w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        Загрузка...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 mr-2" />
                        Загрузить видео
                      </>
                    )}
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/*"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) {
                          const nextLocal = URL.createObjectURL(file)
                          console.log("LOCAL PREVIEW URL", nextLocal)
                          if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
                          setLocalPreviewUrl(nextLocal)
                          setUploadedVideoUrl("")
                          setFormData(prev => ({ ...prev, video_url: "" }))
                          handleVideoUpload(file)
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
            
            {error && (
              <div className="text-red-600 text-sm">{error}</div>
            )}
            
            <Button type="submit" disabled={uploading}>
              Сохранить отзыв
            </Button>
          </form>
        </CardContent>
      </Card>
      
      {/* Список существующих отзывов */}
      <Card>
        <CardHeader>
          <CardTitle>Существующие видеоотзывы ({reviews.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-2 text-gray-600">Загрузка...</p>
            </div>
          ) : reviews.length === 0 ? (
            <p className="text-gray-600 text-center py-8">Видеоотзывов пока нет</p>
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <div key={review.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold">{review.name}</h3>
                        {review.company && (
                          <Badge variant="secondary">{review.company}</Badge>
                        )}
                        <div className="flex items-center gap-1">
                          {renderStars(review.rating)}
                        </div>
                      </div>
                      <p className="text-gray-600 mb-3">{review.text}</p>
                      <div className="flex items-center gap-2 mb-3">
                        <Badge variant={review.is_published ? "default" : "secondary"}>
                          {review.is_published ? 'Опубликован' : 'Черновик'}
                        </Badge>
                        <span className="text-sm text-gray-500">
                          {new Date(review.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <video 
                        src={review.video_url} 
                        controls 
                        className="w-full max-w-md h-32 object-cover rounded"
                      />
                    </div>
                    <div className="flex flex-col gap-2 ml-4">
                      <Button
                        size="sm"
                        variant={review.is_published ? "outline" : "default"}
                        onClick={() => togglePublish(review.id, review.is_published)}
                      >
                        {review.is_published ? (
                          <>
                            <XCircle className="w-4 h-4 mr-1" />
                            Скрыть
                          </>
                        ) : (
                          <>
                            <CheckCircle className="w-4 h-4 mr-1" />
                            Опубликовать
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => deleteReview(review.id)}
                      >
                        <Trash2 className="w-4 h-4 mr-1" />
                        Удалить
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
} 