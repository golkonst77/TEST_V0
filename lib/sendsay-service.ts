import { configured } from "./server-config"
// Сервис для работы с Sendsay API
require('isomorphic-fetch'); // Полифилл для fetch в Node.js
const Sendsay = require('sendsay-api');

export interface SendsayConfig {
  apiKey?: string;
  login?: string;
  sublogin?: string;
  password?: string;
}

export interface EmailCampaign {
  subject: string;
  content: string;
  recipients: string[];
}

export interface SendResult {
  success: boolean;
  sent: number;
  failed: number;
  mode: 'sendsay';
  details?: any;
}

export class SendsayService {
  private sendsay: any;

  constructor(config: SendsayConfig) {
    if (configured(config.apiKey)) {
      this.sendsay = new Sendsay({ apiKey: config.apiKey })
    } else if (configured(config.login) && configured(config.password)) {
      this.sendsay = new Sendsay({
        auth: { login: config.login, sublogin: config.sublogin || "", password: config.password },
      })
    } else {
      throw new Error("Sendsay is not configured")
    }
  }

  // Проверка соединения с Sendsay
  async verifyConnection(): Promise<boolean> {
    try {
      const response = await this.sendsay.request({
        action: 'sys.settings.get',
        list: ['about.id']
      });
      
      return true;
    } catch (error) {
      console.error('❌ Ошибка соединения с Sendsay:');
      return false;
    }
  }

  // Отправка email кампании
  async sendCampaign(campaign: EmailCampaign): Promise<SendResult> {
    try {

      // Подготавливаем данные для отправки
      const campaignData = {
        action: 'issue.send',
        letter: {
          subject: campaign.subject,
          body: {
            html: campaign.content,
            text: this.stripHtml(campaign.content) // Текстовая версия
          }
        },
        sendwhen: 'now',
        users: {
          list: campaign.recipients
        }
      };

      const response = await this.sendsay.request(campaignData);

      if (response.errors && response.errors.length > 0) {
        throw new Error(`Sendsay API ошибки: ${JSON.stringify(response.errors)}`);
      }

      console.log('✅ Кампания отправлена через Sendsay');

      return {
        success: true,
        sent: campaign.recipients.length,
        failed: 0,
        mode: 'sendsay',
      };

    } catch (error) {
      console.error('❌ Ошибка отправки через Sendsay:');
      
      return {
        success: false,
        sent: 0,
        failed: campaign.recipients.length,
        mode: 'sendsay',
        details: "Sendsay request failed"
      };
    }
  }

  // Добавление подписчика
  async addSubscriber(email: string, listId?: string): Promise<boolean> {
    try {
      const response = await this.sendsay.request({
        action: 'member.set',
        email: email,
        // Можно добавить дополнительные поля
        return_fresh: 1
      });

      return true;

    } catch (error) {
      console.error("[lib/sendsay-service.ts] Operation failed");
      return false;
    }
  }

  // Удаление подписчика
  async removeSubscriber(email: string): Promise<boolean> {
    try {
      const response = await this.sendsay.request({
        action: 'member.delete',
        email: email
      });

      return true;

    } catch (error) {
      console.error("[lib/sendsay-service.ts] Operation failed");
      return false;
    }
  }

  // Получение статистики
  async getStatistics(dateFrom?: string, dateTo?: string): Promise<any> {
    try {
      const response = await this.sendsay.request({
        action: 'stat.uni',
        dimension: ['date'],
        filter: {
          date: {
            from: dateFrom || this.getDateWeekAgo(),
            to: dateTo || this.getDateToday()
          }
        }
      });

      return {
        mode: 'sendsay',
        data: response
      };

    } catch (error) {
      console.error('❌ Ошибка получения статистики:');
      return null;
    }
  }

  // Приватные методы
  private stripHtml(html: string): string {
    return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
  }

  private getDateToday(): string {
    return new Date().toISOString().split('T')[0];
  }

  private getDateWeekAgo(): string {
    const date = new Date();
    date.setDate(date.getDate() - 7);
    return date.toISOString().split('T')[0];
  }
}

// Экспорт singleton instance
let sendsayInstance: SendsayService | null = null;

export const getSendsayService = (): SendsayService => {
  if (!sendsayInstance) {
    const config: SendsayConfig = {
      apiKey: process.env.SENDSAY_API_KEY,
      login: process.env.SENDSAY_LOGIN,
      sublogin: process.env.SENDSAY_SUBLOGIN,
      password: process.env.SENDSAY_PASSWORD
    };
    
    sendsayInstance = new SendsayService(config);
  }
  
  return sendsayInstance;
}; 