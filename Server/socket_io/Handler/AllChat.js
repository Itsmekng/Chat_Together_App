const { Op, Sequelize } = require("sequelize");
const { ChatType, ChatMessage, ChatMember, Users } = require("../../Model");


module.exports = (io,socket) => {
    socket.on("AllChat", async (chatId) => {
        const chats = await ChatType.findAll({
            attributes:['id'],
            where: {
                id: chatId
            },
            include: [{
                model: ChatMessage,
                attributes:['ChatTypeId','UserId','message_type','message','status'],
                separate: true,
                order: [["createdAt", "DESC"]],
                limit: 1
                }
            ]
        });
            
        const chatMembers = await ChatMember.findAll({
            attributes:['ChatTypeId','UserId'],
            where:{
                ChatTypeId: chatId,
                UserId:{
                    [Op.ne]:socket.user?.userId
                }
            },
            include:[{
                model: Users,
                attributes:['full_name','id']
            }]
        });

        const pendingChatCount = await ChatMessage.findAll({
            attributes: [
                'ChatTypeId',
                [Sequelize.fn('COUNT', Sequelize.col('id')), 'pendingCount']
            ],
            where: {
                ChatTypeId: chatId,
                status: "pending"
            },
            group: ['ChatTypeId'],
            raw: true
        });

        const finalPendingChatCount = chatId.map(id => ({
            ChatTypeId: id,
            pendingCount: Number(
                pendingChatCount.find(item => item.ChatTypeId == id)?.pendingCount || 0
            )
        }));

        socket.emit("AllChat", {chats ,chatMembers ,pendingChatCount:finalPendingChatCount });
    });
}