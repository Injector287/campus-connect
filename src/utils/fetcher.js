/**
 * Client-side SWR fetcher with automatic 401 session recovery.
 * If an API call returns 401, attempts to re-authenticate using the most recent
 * saved session in `localStorage.erp_sessions` before retrying once.
 *
 * @param {string} url - API endpoint to fetch.
 * @returns {Promise<any>} Parsed JSON response.
 */
export const fetcher = async (url) => {
  let res = await fetch(url)
  
  if (res.status === 401) {
    try {
      const sessions = JSON.parse(localStorage.getItem('erp_sessions') || '[]')
      if (sessions.length > 0) {
        const lastSession = sessions[sessions.length - 1]
        const loginRes = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
             username: lastSession.username, 
             password: lastSession.password,
             stayLoggedIn: true
          })
        })
        
        if (loginRes.ok) {
          // Re-attempt original request
          res = await fetch(url)
        } else {
          const error = new Error('Unauthorized')
          error.status = 401
          throw error
        }
      } else {
        const error = new Error('Unauthorized')
        error.status = 401
        throw error
      }
    } catch (e) {
      if (e.status === 401) throw e
      const error = new Error('Unauthorized')
      error.status = 401
      throw error
    }
  }

  const json = await res.json()
  if (json.error) {
    throw new Error(json.error)
  }
  return json
}
