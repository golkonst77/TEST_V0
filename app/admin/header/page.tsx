"use client"

import { adminFetch } from "@/lib/admin-fetch"
import { AdminLayout } from "@/components/admin-layout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Save, Eye, RotateCcw, Upload, Image } from "lucide-react"
import { useState, useEffect } from "react"
import { toast } from "sonner"

interface HeaderConfig {
  logo: {
    text: string
    show: boolean
    type: "text" | "image"
    imageUrl?: string
  }
  phone: {
    number: string
    show: boolean
  }
  social: {
    telegram: string
    vk: string
    show: boolean
  }
  ctaButton: {
    text: string
    show: boolean
  }
  layout: {
    sticky: boolean
    background: "white" | "transparent" | "colored"
    height: number
  }
}

const defaultConfig: HeaderConfig = {
  logo: {
    text: "ПростоБюро",
    show: true,
    type: "text",
    imageUrl: "",
  },
  phone: {
    number: "",
    show: true,
  },
  social: {
    telegram: "@prostoburo",
    vk: "vk.com/buh_urist",
    show: true,
  },
  ctaButton: {
    text: "Получить консультацию",
    show: true,
  },
  layout: {
    sticky: true,
    background: "white",
    height: 64,
  },
}

export default function HeaderEditor() {
  const [config, setConfig] = useState<HeaderConfig>(defaultConfig)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [uploadingLogo, setUploadingLogo] = useState(false)

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const [settingsResponse, headerResponse] = await Promise.all([
          adminFetch("/api/admin/settings", { cache: "no-store" }),
          adminFetch("/api/admin/header-config", { cache: "no-store" }),
        ])
        if (settingsResponse.ok) {
          const settings = await settingsResponse.json()
          const headerPayload = headerResponse.ok ? await headerResponse.json() : null
          const persistedHeader = headerPayload?.config || null
          console.log("HeaderEditor: Fetched settings:", settings)
          
          // Преобразуем данные из settings в формат header
          const headerConfig: HeaderConfig = {
            logo: {
              text: settings.logoText || settings.siteName || "ПростоБюро",
              show: settings.logoShow !== undefined ? settings.logoShow : true,
              type: settings.logoType || "text",
              imageUrl: settings.logoImageUrl || "",
            },
            phone: {
              number: settings.phone || "",
              show: true,
            },
            social: {
              telegram: settings.telegram || "https://t.me/prostoburo",
              vk: settings.vk || "https://m.vk.com/buh_urist?from=groups",
              show: true,
            },
            ctaButton: {
              text: persistedHeader?.ctaText || "Получить консультацию",
              show: true,
            },
            layout: {
              sticky: true,
              background: "white",
              height: 64,
            },
          }
          
          setConfig(headerConfig)
        }
      } catch (error) {
        console.error("Error fetching settings:")
        setConfig(defaultConfig)
      } finally {
        setLoading(false)
      }
    }

    fetchConfig()
  }, [])

  const saveConfig = async () => {
    setSaving(true)
    try {
      // Преобразуем header config в формат settings
      const settingsData = {
        siteName: config.logo.text,
        phone: config.phone.number,
        telegram: config.social.telegram,
        vk: config.social.vk,
        logoType: config.logo.type,
        logoImageUrl: config.logo.imageUrl,
        logoText: config.logo.text,
        logoShow: config.logo.show,
        // Остальные поля оставляем как есть
      }

      const response = await adminFetch("/api/admin/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(settingsData),
      })

      if (response.ok) {
        const headerResponse = await adminFetch("/api/admin/header-config", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ctaText: config.ctaButton.text,
          }),
        })

        if (!headerResponse.ok) {
          throw new Error("Header config save failed")
        }

        console.log("Header configuration saved successfully")
        toast.success("Конфигурация шапки сохранена")
      } else {
        console.error("Failed to save header configuration")
        toast.error("Не удалось сохранить конфигурацию шапки")
      }
    } catch (error) {
      console.error("Error saving header configuration:")
      toast.error("Не удалось сохранить конфигурацию шапки")
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    setConfig(defaultConfig)
    toast.info("Настройки сброшены к значениям по умолчанию")
  }

  const updateConfig = (path: string, value: any) => {
    console.log("HeaderEditor: Updating config path:", path, "value:", value)
    setConfig((prev) => {
      const newConfig = { ...prev }
      const keys = path.split(".")
      let current: any = newConfig

      for (let i = 0; i < keys.length - 1; i++) {
        current = current[keys[i]]
      }

      current[keys[keys.length - 1]] = value
      console.log("HeaderEditor: New config:", newConfig)
      return newConfig
    })
  }

  const handleLogoUpload = async (file: File) => {
    setUploadingLogo(true)
    const formData = new FormData()
    formData.append('file', file)

    try {
      console.log("HeaderEditor: Uploading logo file:", file.name)
      const response = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      })

      if (response.ok) {
        const data = await response.json()
        console.log("HeaderEditor: Upload result:")
        updateConfig("logo.imageUrl", data.url)
        toast.success("Логотип загружен!")
        
        // Автосохранение после загрузки
        setTimeout(() => {
          saveConfig()
        }, 500)
      } else {
        const errorData = await response.json()
        console.error("HeaderEditor: Upload error:", errorData)
        toast.error(errorData.error || "Ошибка при загрузке логотипа")
      }
    } catch (error) {
      console.error('HeaderEditor: Upload exception:')
      toast.error("Ошибка при загрузке логотипа")
    } finally {
      setUploadingLogo(false)
    }
  }

  if (loading) {
    return (
      <AdminLayout title="Редактор шапки сайта" description="Логотип, контакты, кнопка и оформление. Меню формируется по видимости секций.">
        <div className="p-6 text-center">
          <div className="w-8 h-8 border-2 border-gray-300 border-t-blue-600 rounded-full animate-spin mx-auto mb-2"></div>
          <p className="text-sm text-gray-600">Загрузка редактора...</p>
        </div>
      </AdminLayout>
    )
  }

  return (
    <AdminLayout 
      title="Редактор шапки сайта" 
      description="Логотип, контакты, кнопка и оформление. Меню формируется по видимости секций."
      actions={
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="h-4 w-4 mr-2" />
            Сброс
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href="/" target="_blank">
              <Eye className="h-4 w-4 mr-2" />
              Просмотр
            </a>
          </Button>
          <Button onClick={saveConfig} disabled={saving} size="sm">
            <Save className="h-4 w-4 mr-2" />
            {saving ? "Сохранение..." : "Сохранить"}
          </Button>
        </div>
      }
    >
      <div className="p-6">
        <Tabs defaultValue="content" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="content">Контент</TabsTrigger>
            <TabsTrigger value="layout">Оформление</TabsTrigger>
          </TabsList>

          <TabsContent value="content" className="space-y-4">
            <Card className="border border-gray-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Логотип</CardTitle>
                <CardDescription className="text-sm">Основные элементы шапки</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="logo-show" className="text-sm">Показывать логотип</Label>
                  <Switch
                    id="logo-show"
                    checked={config.logo.show}
                    onCheckedChange={(checked) => updateConfig("logo.show", checked)}
                  />
                </div>
                {config.logo.show && (
                  <div className="space-y-4">
                    <div>
                      <Label className="text-sm">Тип логотипа</Label>
                      <Select value={config.logo.type} onValueChange={(value) => updateConfig("logo.type", value)}>
                        <SelectTrigger className="h-8 text-sm mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white z-50">
                          <SelectItem value="text">Текстовый</SelectItem>
                          <SelectItem value="image">Изображение</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {config.logo.type === "text" ? (
                      <div>
                        <Label htmlFor="logo-text" className="text-sm">Текст логотипа</Label>
                        <Input
                          id="logo-text"
                          value={config.logo.text}
                          onChange={(e) => updateConfig("logo.text", e.target.value)}
                          className="h-8 text-sm mt-1"
                        />
                      </div>
                    ) : (
                      <div>
                        <Label className="text-sm">Изображение логотипа</Label>
                        <div className="mt-2 space-y-3">
                          {config.logo.imageUrl && (
                            <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
                              <Image className="h-5 w-5 text-gray-400" />
                              <div className="flex-1">
                                <p className="text-sm font-medium text-gray-900">Текущий логотип</p>
                                <p className="text-xs text-gray-500">{config.logo.imageUrl}</p>
                              </div>
                              <img 
                                src={config.logo.imageUrl} 
                                alt="Логотип" 
                                className="h-10 w-10 object-contain rounded border"
                              />
                            </div>
                          )}
                          <div className="flex items-center space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => document.getElementById('logo-upload')?.click()}
                              className="flex items-center space-x-2"
                              disabled={uploadingLogo}
                            >
                              <Upload className="h-4 w-4" />
                              <span>{uploadingLogo ? "Загрузка..." : "Загрузить логотип"}</span>
                            </Button>
                            <input
                              id="logo-upload"
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) {
                                  handleLogoUpload(file)
                                }
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="layout" className="space-y-4">
            <Card className="border border-gray-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Внешний вид</CardTitle>
                <CardDescription className="text-sm">Настройка стилей и поведения шапки</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="sticky" className="text-sm">Закрепленная шапка</Label>
                  <Switch
                    id="sticky"
                    checked={config.layout.sticky}
                    onCheckedChange={(checked) => updateConfig("layout.sticky", checked)}
                  />
                </div>
                <div>
                  <Label className="text-sm">Фон шапки</Label>
                  <Select value={config.layout.background} onValueChange={(value) => updateConfig("layout.background", value)}>
                    <SelectTrigger className="h-8 text-sm mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white z-50">
                      <SelectItem value="white">Белый</SelectItem>
                      <SelectItem value="transparent">Прозрачный</SelectItem>
                      <SelectItem value="colored">Цветной</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm">Высота шапки</Label>
                  <Select value={config.layout.height.toString()} onValueChange={(value) => updateConfig("layout.height", parseInt(value))}>
                    <SelectTrigger className="h-8 text-sm mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white z-50">
                      <SelectItem value="56">Компактная (56px)</SelectItem>
                      <SelectItem value="64">Обычная (64px)</SelectItem>
                      <SelectItem value="72">Большая (72px)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  )
}
