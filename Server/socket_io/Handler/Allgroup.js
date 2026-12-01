const { Op, Sequelize } = require("sequelize");
const { ChatType, ChatMessage, ChatMember, Users } = require("../../Model");


module.exports = (io,socket) => {
    socket.on("groupChat", async (chatId) => {
        const chats = await ChatType.findAll({
            attributes:['chatName','id'],
            where: {
                id: chatId
            },
            order: [['id', 'DESC']],
            include: [
                {
                    model: ChatMessage,
                    attributes:['seenUser','message_type','message','UserId'],
                    separate: true,
                    order: [["createdAt", "DESC"]],
                    limit: 1,
                    include: [
                        {
                            model: Users,
                            attributes:['full_name'],
                            foreignKey: "UserId"
                        }
                    ]
                }
            ]
        });

        const pendingChatCount = await ChatMessage.findAll({
            attributes: [
                'ChatTypeId',
                'id',
                'seenUser'
            ],
            where: {
                ChatTypeId: chatId,
                status: "pending"
            },
            order: [['ChatTypeId', 'DESC']],
            raw: true
        });

        let finalPendingChatCount = [];

        for (let i = 0; i < chatId.length; i++) {
            let count = 0;
            for (let j = 0; j < pendingChatCount.length; j++) {
                if (pendingChatCount[j].ChatTypeId == chatId[i]) {
                    let seenUsers = pendingChatCount[j].seenUser ? pendingChatCount[j].seenUser.split(',').map(id => id.trim()) : [];
                    if (!seenUsers.includes(String(socket.user.userId))) {
                        count++;
                    }
                }
            }

            finalPendingChatCount.push({
                chatTypeId: chatId[i],
                pendingCount: count
            });
        }

        // Highest pending messages first
        finalPendingChatCount.sort((a, b) =>
            b.pendingCount - a.pendingCount
        );

        socket.emit("groupChat", {chats , pendingChatCount:finalPendingChatCount});
    });
}