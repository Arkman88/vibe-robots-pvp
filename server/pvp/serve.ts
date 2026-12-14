import { createServer } from 'node:http'
import { ROOM_PATH } from '../../src/network/rooms'
import { attachRooms } from './attachRooms'

const server = createServer((_request, response) => response.writeHead(404).end())

server.on('upgrade', (request, socket) => {
  if (request.url !== ROOM_PATH) {
    socket.destroy()
  }
})
attachRooms(server, process.env.ORIGIN ?? 'https://viberobots.ru')
server.listen(Number(process.env.PORT ?? 18643), '127.0.0.1')
