import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Home } from '@/pages/Home'
import { NewMeeting } from '@/pages/NewMeeting'
import { Room } from '@/pages/Room'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/new" element={<NewMeeting />} />
        <Route path="/meeting/:code" element={<Room />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
