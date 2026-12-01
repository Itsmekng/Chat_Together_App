module.exports = (io,socket) => {
    socket.on("typing:start", ({ActiveUser ,chatId}) => {
        socket.to(chatId).emit("typing:update", { ActiveUser, isTyping: true });
    });

    socket.on("typing:stop", ({ActiveUser ,chatId}) => {
        socket.to(chatId).emit("typing:update", { ActiveUser, isTyping: false });
    });
}