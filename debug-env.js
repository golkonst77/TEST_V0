// Only report presence. Supply the environment via the calling process.
console.log("SENDSAY_API_KEY:", process.env.SENDSAY_API_KEY?.trim() ? "SET" : "MISSING")
