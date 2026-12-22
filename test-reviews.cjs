// Тест для проверки отзывов в Supabase
require('dotenv').config({ path: '.env.local' })

const { createClient } = require('@supabase/supabase-js')

async function testReviews() {
  try {
    const supabaseUrl = process.env.SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !supabaseKey) {
      console.error('Missing environment variables')
      return
    }
    
    const supabase = createClient(supabaseUrl, supabaseKey)
    
    // Проверяем таблицу reviews
    const { data: reviews, error } = await supabase
      .from('reviews')
      .select('*')
      .limit(5)
    
    if (error) {
      console.error('Error fetching reviews:')
    } else {

      reviews.forEach((review, index) => {

      })
    }
    
  } catch (error) {
    console.error('Exception:')
  }
}

testReviews()
