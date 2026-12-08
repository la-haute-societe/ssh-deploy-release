FROM alpine:3

# GNU tar is required (--warning option), unzip for zip archives, rsync for synchronize mode
RUN apk add --no-cache openssh rsync tar unzip bash \
    && ssh-keygen -A \
    && adduser -D -s /bin/bash deploy \
    && sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication yes/' /etc/ssh/sshd_config

COPY entrypoint.sh /entrypoint.sh

EXPOSE 22
ENTRYPOINT ["/bin/sh", "/entrypoint.sh"]
