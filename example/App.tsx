import { useState } from 'react'
import { Form, Input } from 'tdesign-react'
import { LTCPlayer, LTCToolkit } from '../src/index'
import './App.css'

function App() {
  const [count, setCount] = useState(0)

  return (
    <div>
      <Form>
        <Input />
      </Form>
    </div>
  )
}

export default App
